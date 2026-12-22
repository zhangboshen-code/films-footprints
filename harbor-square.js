/* Built additions to the old quay. Each shop and prop keeps its own local
   coordinate system so the unbatched town can also be taken into Blender. */
(() => {
  'use strict';
  const T=window.THREE, TAU=Math.PI*2;
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  const clamp=x=>Math.min(1,Math.max(0,x));
  const grainColors=['#795238','#835e41','#8d6847','#785840','#906d4c'];
  const stones=['#7e7971','#696b67','#8d8980','#777a72','#858276'];
  function generator(seed){
    return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  class Joinery {
    constructor(world){
      this.world=world; this.forms=new Map(); this.cache=new Map();
      this.pose=new T.Object3D(); this.normalMatrix=new T.Matrix3();
      this.point=new T.Vector3(); this.normal=new T.Vector3();
    }
    form(key,make){
      if(!this.forms.has(key)){
        const raw=make(),geo=raw.index?raw.toNonIndexed():raw;
        if(geo!==raw)raw.dispose();
        this.forms.set(key,geo);
      }
      return this.forms.get(key);
    }
    data(group,material){
      let batch=this.cache.get(group);
      if(!batch){batch=new Map();this.cache.set(group,batch);}
      let entry=batch.get(material);
      if(!entry){entry={xyz:[],n:[],c:[],uv:[]};batch.set(material,entry);}
      return entry;
    }
    part(group,mat,color,geo,p,s,rot){
      const obj=this.pose;
      obj.position.copy(p);obj.scale.copy(s);
      if(rot?.isQuaternion)obj.quaternion.copy(rot);else obj.rotation.set(...(rot||[0,0,0]));
      obj.updateMatrix();const normalMatrix=this.normalMatrix.getNormalMatrix(obj.matrix);
      const a=geo.attributes.position,b=geo.attributes.normal,data=this.data(group,mat);
      const ink=new T.Color(color).convertSRGBToLinear();
      for(let i=0;i<a.count;i++){
        const pt=this.point.fromBufferAttribute(a,i).applyMatrix4(obj.matrix);
        const n=this.normal.fromBufferAttribute(b,i).applyNormalMatrix(normalMatrix);
        data.xyz.push(pt.x,pt.y,pt.z);data.n.push(n.x,n.y,n.z);data.c.push(ink.r,ink.g,ink.b);
        if(mat.userData.paintedUv){const uv=geo.attributes.uv;data.uv.push(uv.getX(i),uv.getY(i));}
      }
    }
    block(g,m,c,x,y,z,w,h,d,rot){
      this.part(g,m,c,this.form('block',()=>new T.BoxGeometry(1,1,1)),v(x,y,z),v(w,h,d),rot);
    }
    spindle(g,m,c,a,b,r1,r2=r1,n=8){
      const dir=b.clone().sub(a),length=dir.length(),taper=r2/r1;
      const geo=this.form('lathe:'+taper.toFixed(3)+':'+n,()=>new T.CylinderGeometry(taper,1,1,n));
      this.part(g,m,c,geo,a.clone().lerp(b,.5),v(r1,length,r1),new T.Quaternion().setFromUnitVectors(v(0,1,0),dir.normalize()));
    }
    orb(g,m,c,x,y,z,rx,ry,rz,rot){
      this.part(g,m,c,this.form('pebble',()=>new T.IcosahedronGeometry(1,1)),v(x,y,z),v(rx,ry,rz),rot);
    }
    tri(g,m,c,a,b,d,canopyCenter,triangleUv){
      const normal=b.clone().sub(a).cross(d.clone().sub(a)).normalize(),entry=this.data(g,m);
      const ink=new T.Color(c).convertSRGBToLinear();
      for(const p of [a,b,d]){
        const n=canopyCenter?this.normal.copy(p).sub(canopyCenter).normalize():normal;
        entry.xyz.push(p.x,p.y,p.z);entry.n.push(n.x,n.y,n.z);
        const heat=m.userData.flamePaint?.(ink,p.y)||ink;
        entry.c.push(heat.r,heat.g,heat.b);
      }
      if(triangleUv)entry.uv.push(...triangleUv);
    }
    close(){
      for(const [g,batch] of this.cache)for(const [mat,data] of batch){
        const geo=this.world._geo(new T.BufferGeometry());
        geo.setAttribute('position',new T.Float32BufferAttribute(data.xyz,3));
        geo.setAttribute('normal',new T.Float32BufferAttribute(data.n,3));
        geo.setAttribute('color',new T.Float32BufferAttribute(data.c,3));geo.computeBoundingSphere();
        if(data.uv.length)geo.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));
        const mesh=new T.Mesh(geo,mat);mesh.name=g.name+' / '+mat.name;
        if(mat.userData.harborRenderOnly){mesh.userData.harborRenderOnly=true;mesh.renderOrder=2;}
        mesh.castShadow=!mat.userData.noShadow;mesh.receiveShadow=!mat.userData.noShadow&&!mat.userData.paintedEave;g.add(mesh);
      }
      this.cache.clear();for(const geo of this.forms.values())geo.dispose();this.forms.clear();
    }
  }

  function group(parent,name,x=0,y=0,z=0,angle=0){
    const g=new T.Group();g.name=name;g.position.set(x,y,z);g.rotation.y=angle;parent.add(g);return g;
  }
  function finishes(w){
    const surface=(name,opts={})=>{
      const mat=w._mat(new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.86,...opts}));
      mat.name=name;return mat;
    };
    const m={
      body:surface('Hand-painted timber, lime and stone'),
      roof:window.HarborPigments.slate(surface('Gouache roof slopes')),
      wall:surface('Sheltered plaster and timber'),
      gable:window.HarborPigments.gable(surface('Timber gables')),
      pine:surface('Fir needles',{side:T.DoubleSide}),
      brass:surface('Painted glass and burnished brass',{roughness:.83,metalness:.04}),
      panes:surface('Lamplit shop windows',{emissive:0xffa44b,emissiveIntensity:.6,roughness:.38}),
      bulbs:surface('Beeswax-gold tree bulbs',{emissive:0xffb251,emissiveIntensity:1.4,roughness:.35}),
      fire:surface('Amber flame',{emissive:0xff6613,emissiveIntensity:1.6,side:T.DoubleSide}),
      heart:surface('Golden ember heart',{emissive:0xffba4e,emissiveIntensity:2.2,side:T.DoubleSide})
    };
    for(const s of [m.panes,m.bulbs,m.fire,m.heart]){s.emissive.convertSRGBToLinear();s.userData.noShadow=true;}
    m.gable.userData.paintedEave=true;
    for(const surface of [m.panes,m.wall,m.roof])surface.userData.paintedUv=true;
    function roomCoords(s){
      s.vertexShader='varying vec2 roomUv;\n'+s.vertexShader;
      s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nroomUv=uv;');
      s.fragmentShader='varying vec2 roomUv;\n'+s.fragmentShader;
    }
    m.panes.onBeforeCompile=s=>{
      roomCoords(s);
      s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        ${window.HarborPigments.paneInk}
        vec2 edge=min(roomUv,1.-roomUv);
        float frame=smoothstep(0.,.13,min(edge.x,edge.y));
        float curtain=smoothstep(.13,.19,roomUv.x+.025*sin(roomUv.y*4.));
        vec2 lamp=(roomUv-vec2(.62,.44))*vec2(2.7,2.1);
        float lamplight=exp(-dot(lamp,lamp)*2.);
        totalEmissiveRadiance*=mix(.29,.76+.48*lamplight,frame)*mix(.48,1.,curtain)*(1.-sashInk*.8);
      `);
    };
    m.spill=w._mat(new T.MeshBasicMaterial({color:0xffffff,vertexColors:true,transparent:true,
      blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,toneMapped:false}));
    m.spill.name='Reflected amber on shop facade';Object.assign(m.spill.userData,{noShadow:true,paintedUv:true,harborRenderOnly:true});
    m.spill.onBeforeCompile=s=>{
      roomCoords(s);
      s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 d=(roomUv-.5)*2.; float fall=max(0.,1.-dot(d,d));
        diffuseColor.a*=fall*fall; `);
    };
    for(const [mat,stops] of [
      [m.fire,['#c34318','#ffab40','#ed6028','#8d281b']],
      [m.heart,['#ed751e','#ffe9a1','#ffae46','#da5a24']]
    ]){
      const swatches=stops.map(s=>new T.Color(s).convertSRGBToLinear());
      mat.userData.flamePaint=(out,y)=>{
        const ramp=clamp((y-.23)/(mat===m.heart?.58:.95))*2.9999;
        const i=Math.floor(ramp);return out.copy(swatches[i]).lerp(swatches[i+1],ramp-i);
      };
      // Use the painted heat ramp for emitted light, so the tips and the
      // embers can be red while the much shorter inner flame is yellow.
      mat.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance = vColor.rgb * 1.03;');
      };
      mat.customProgramCacheKey=()=>'painted-ember-v23';
    }
    m.pine.userData.harborSeasonSurface='pine';m.roof.userData.harborSeasonSurface='roof';
    m.wall.onBeforeCompile=s=>{
      roomCoords(s);
      s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float eave=.91-.035*roomUv.x;
        float aa=max(.008,fwidth(roomUv.y));
        float under=smoothstep(eave-aa,eave+aa,roomUv.y);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.73,.82),under);
      `);
    };
    m.wall.customProgramCacheKey=()=>'market-eaves-26';
    return m;
  }

  function windowBox(a,m,g,x,y,z,w,h,shutters=true){
    const block=(c,dx,dy,dz,sx,sy,sz)=>a.block(g,m.body,c,x+dx,y+dy,z+dz,sx,sy,sz);
    block('#483a32',0,0,.015,w+.15,h+.14,.14);
    a.block(g,m.panes,'#9f7752',x,y,z+.095,w-.09,h-.085,.04);
    windowGlow(a,m,g,x,y,z,w,h);
    for(const ox of [-w*.5,w*.5])block('#604d3e',ox,0,.15,.075,h+.12,.10);
    for(const oy of [-h*.5,h*.5])block('#715a40',0,oy,.151,w+.1,.075,.11);
    block('#99744b',0,-h*.55-.025,.19,w+.28,.095,.27);
    if(shutters)for(const side of [-1,1]){
      const dx=side*(w*.5+.20);
      block('#38594e',dx,0,.085,.30,h+.05,.085);
    }
  }
  function windowGlow(a,m,g,x,y,z,w,h){
    const plane=a.form('window halo',()=>new T.PlaneGeometry(1,1));
    a.part(g,m.spill,'#e89a56',plane,v(x,y,z+.035),v(w*2.25,h*2.02,1));
  }

  function roof(a,m,g,w,d,y,rise,colors){
    const hw=w*.5+.28,depth=d+.58,ang=Math.atan2(rise,hw),run=Math.hypot(hw,rise);
    for(const side of [-1,1]){
      const geo=a.form('gable/'+run+'/'+depth+'/'+side,()=>window.HarborPigments.roofGeometry(new T.BoxGeometry(1,1,1),run,depth,side));
      a.part(g,m.roof,colors[1]||colors[0],geo,v(side*hw*.5,y+rise*.5+.065,0),v(run+.05,.17,depth),[0,0,-side*ang]);
      for(const z of [-depth*.5,depth*.5])a.spindle(g,m.body,'#84694b',v(0,y+rise,z),v(side*hw,y,z),.083,.065,6);
    }
    a.block(g,m.body,colors[0],0,y+rise+.14,0,.21,.15,depth+.085);
    for(const sign of [-1,1]){
      const z=sign*(d*.5+.003),wall='#99744c';
      if(sign>0)a.tri(g,m.gable,wall,v(-w*.5,y,z),v(w*.5,y,z),v(0,y+rise,z),null,[0,0,1,0,.5,1]);
      else a.tri(g,m.gable,wall,v(0,y+rise,z),v(w*.5,y,z),v(-w*.5,y,z),null,[.5,1,1,0,0,0]);
      for(const px of [-w*.28,0,w*.28])a.block(g,m.body,'#5c4736',px,y+rise*(1-Math.abs(px)/hw)*.48,z,.095,rise*(1-Math.abs(px)/hw),.075);
    }
  }

  function chalet(a,m,g,bakery){
    const w=bakery?3.75:3.35,d=bakery?2.95:3.20,h=bakery?4.45:5.1;
    const rng=generator(bakery?131:243),front=d*.5, wall=bakery?'#cca981':'#bb805e';
    a.block(g,m.wall,wall,0,(h+.36)*.5,0,w,h-.36,d);
    a.block(g,m.body,'#817764',0,.18,0,w+.13,.45,d+.12);
    for(let row=0;row<2;row++)for(let col=0;col<7;col++){
      const x=(col-3)*w/7;
      a.block(g,m.body,stones[(row+col)%5],x,.08+row*.19,front+.073,w/7-.034,.16,.11);
    }
    for(const corner of [-1,1])for(const side of [-1,1])a.block(g,m.body,'#69503b',corner*(w*.5-.06),h*.52,side*(d*.5-.035),.13,h*.96,.13);
    for(const y of [2.15,h-.06])a.block(g,m.body,'#614c37',0,y,.01,w+.12,.15,d+.12);
    for(const x of [-w*.24,w*.24])windowBox(a,m,g,x,h-.93,front,.71,1.06);
    a.block(g,m.body,'#594b3c',.65,1,front+.025,.99,1.97,.09);
    for(let i=0;i<5;i++)a.block(g,m.body,grainColors[i],.65+(i-2)*.158,1.01,front+.092,.15,1.78,.065);
    a.block(g,m.panes,'#a5815b',.65,1.46,front+.143,.52,.43,.045);
    windowGlow(a,m,g,.65,1.46,front+.12,.52,.43);
    a.orb(g,m.brass,'#daa655',1.0,.91,front+.17,.043,.043,.043);
    windowBox(a,m,g,-.83,1.23,front,.79,.84,false);
    const side=group(g,'Side sash',w*.5,0,0,Math.PI*.5);
    windowBox(a,m,side,0,h-.96,0,.76,1.02,false);
    for(let i=0;i<2;i++)a.block(g,m.body,stones[i+1],.65,.075+i*.12,front+.44-i*.16,1.16,.16,.41);
    roof(a,m,g,w,d,h,bakery?1.37:1.65,bakery?['#93503b','#a55839','#784438','#a55e43']:['#47606a','#526774','#586e78','#647986']);
    const cy=h+.98;
    a.block(g,m.body,'#82746a',-.99,cy,-.74,.44,1.75,.50);
    for(let j=0;j<4;j++)a.block(g,m.body,stones[j],-.99,cy-.26+j*.25,-.73,.45,.055,.51);
    a.block(g,m.body,'#5a534b',-.99,cy+.9,-.74,.56,.12,.63);
    if(bakery){
      // Hanging wrought-iron sign, a raised wheatsheaf and bread on the shop ledge.
      a.spindle(g,m.body,'#3f4240',v(-w*.47,2.84,front),v(-w*.47,2.84,front+.96),.038);
      a.spindle(g,m.body,'#3f4240',v(-w*.47,2.5,front),v(-w*.47,2.84,front+.64),.031);
      a.block(g,m.body,'#6c432e',-w*.47,2.47,front+.67,.10,.58,.61);
      a.block(g,m.body,'#956f44',-.83,.73,front+.31,1.17,.12,.52);
      for(let i=0;i<3;i++)a.orb(g,m.body,'#cc9957',-1.14+i*.29,.84,front+.35,.15,.10,.14);
    }else{
      const y=2.63;
      a.block(g,m.body,'#856148',0,y,front+.28,w+.18,.13,.69);
      for(let i=0;i<13;i++)a.block(g,m.body,grainColors[i%5],(i-6)*(w/13),y+.38,front+.61,.09,.73,.08);
      a.block(g,m.body,'#8d6c52',0,y+.77,front+.61,w+.19,.11,.13);
    }
  }

  // Hillside houses sit across the contour. The masonry continues downhill
  // to the actual terrain at all four corners, with the cellar door at grade.
  function grade(a,g,x,z){
    const p=g.localToWorld(v(x,0,z));
    return (a.world.groundAt(p.x,p.z)??p.y)-p.y;
  }
  function settleTerrace(world,g){
    // Cut a small bench out of the existing hillside, blending its toe and
    // upper cut back into untouched terrain. Terrain and queries use one mesh.
    const mesh=world.terrainMesh.geometry,p=mesh.attributes.position;
    const angle=g.rotation.y,cs=Math.cos(angle),sn=Math.sin(angle),centre=g.position;
    for(let i=0;i<p.count;i++){
      const dx=p.getX(i)-centre.x,dz=p.getZ(i)-centre.z;
      if(Math.abs(dx)>6 || Math.abs(dz)>6)continue;
      const x=cs*dx-sn*dz,z=sn*dx+cs*dz;
      const reach=Math.hypot(Math.max(0,Math.abs(x)-2.45),Math.max(0,Math.abs(z)-1.95));
      if(reach>=1.9)continue;
      const t=clamp(reach/1.9),h=centre.y+Math.max(-1.68,Math.min(1.05,-z*.93))-.07*x;
      p.setY(i,T.MathUtils.lerp(h,p.getY(i),t*t*(3-2*t)));
    }
    p.needsUpdate=true;
  }
  function cellar(a,m,g,w,d,entryX){
    const z=d*.5, ground=[-w*.5,w*.5].flatMap(x=>[-z,z+.12].map(cz=>grade(a,g,x,cz)));
    const base=Math.min(...ground)-.14, floor=grade(a,g,entryX,z+.17)+.06, top=.12;
    a.block(g,m.body,'#706d62',0,(base+top)/2,0,w+.12,top-base,d+.08);
    const rows=Math.ceil((top-base)/.27),ink=['#998f79','#8f8778','#807e71','#9d9484','#8b8271'];
    for(let j=0;j<rows;j++){
      const offset=j%2*.5;
      for(let i=0;i<9;i++){
        const l=Math.max(0,i-offset),r=Math.min(8,i+1-offset);if(r<=l)continue;
        a.block(g,m.body,ink[(i*3+j)%5],((r+l)/16-.5)*w,top-(j+.5)*.27,z+.05,(r-l)*w/8-.021,.247,.07);
      }
    }
    const dh=Math.min(1.74,Math.max(.8,top-floor-.06));
    a.block(g,m.body,'#443c31',entryX,floor+dh*.5,z+.113,.99,dh,.092);
    for(let i=0;i<6;i++)a.block(g,m.body,grainColors[(3+i)%5],entryX+(i-2.5)*.142,floor+dh*.49,z+.17,.136,dh-.095,.045);
    for(const frac of [.28,.73])a.block(g,m.body,'#464844',entryX-.23,floor+dh*frac,z+.208,.29,.043,.039);
    a.block(g,m.body,'#b0a18a',entryX,floor+dh+.07,z+.13,1.18,.14,.19);
    a.block(g,m.body,'#939081',entryX,floor-.02,z+.26,1.12,.14,.41);
  }
  function switchback(a,m,g,entryX,d,endX,endZ){
    // Each individual flagstone lands in the hill, including the sharp turns.
    const startZ=d*.5+.48;
    const bends=[[entryX,startZ],[endX*.95,startZ+.20],[endX*1.29,startZ+1.00],[endX,endZ]];
    for(let j=1;j<bends.length;j++){
      const [ax,az]=bends[j-1],[bx,bz]=bends[j],dx=bx-ax,dz=bz-az;
      const n=Math.ceil(Math.max(Math.hypot(dx,dz)/.52,Math.abs(grade(a,g,bx,bz)-grade(a,g,ax,az))/.24));
      const length=Math.hypot(dx,dz)/n;
      for(let i=0;i<n;i++){
        const t=(i+.5)/n,x=ax+dx*t,z=az+dz*t;
        const yaw=Math.atan2(dx,dz),sx=Math.cos(yaw)*.43,sz=-Math.sin(yaw)*.43;
        const h=grade(a,g,x,z),bottom=Math.min(h-.2,grade(a,g,x+sx,z+sz)-.13,grade(a,g,x-sx,z-sz)-.13);
        a.block(g,m.body,stones[(i+j)%stones.length],x,(bottom+h+.085)*.5,z,.86,h+.085-bottom,length+.012,[0,yaw,0]);
      }
    }
    const side=Math.sign(endX);
    for(let i=0;i<4;i++){
      const x=-side*(2.15+i*.35+[.15,-.02,.08,-.03][i]),z=.44+i*.36;
      const h=grade(a,g,x,z);
      a.orb(g,m.body,stones[i],x,h-.17,z,.30+i*.03,.28,.32);
      if(i!==2){
        const s=[.92,1.19,1,.67][i];
        a.orb(g,m.pine,'#475741',x,h+.09*s,z,.41*s,.36*s,.32*s);
        a.orb(g,m.pine,'#60705a',x-.19*s,h+.20*s,z+.14*s,.27*s,.21*s,.22*s);
      }
    }
    for(let i=0;i<3;i++){
      const x=-side*(2.10+i*.51),z=1.68+i*.42,b=grade(a,g,x,z),top=b+.63;
      a.spindle(g,m.body,'#796749',v(x,b-.08,z),v(x,top,z),.067,.056,7);
      if(i){const px=x+side*.51,pz=z-.42;
        a.spindle(g,m.body,'#948261',v(px,grade(a,g,px,pz)+.47,pz),v(x,top-.16,z),.038,.041,7);
      }
    }
  }
  function cheeseLoft(a,m,g){
    const w=3.65,d=2.72,h=2.68,z=d*.5;
    cellar(a,m,g,w,d,-.74);
    a.block(g,m.wall,'#a9845c',0,h*.5+.08,0,w,h-.13,d);
    for(let i=0;i<12;i++)a.block(g,m.body,grainColors[(i*3)%5],(i-5.5)*w/12,h*.52,z+.024,w/12-.029,h-.20,.062);
    for(const side of [-1,1]){
      a.block(g,m.body,'#62513c',side*(w*.5-.07),h*.51,z+.089,.14,h,.15);
      a.spindle(g,m.body,'#73583d',v(side*1.50,.04,z+.12),v(side*1.06,.44,z+.65),.075,.062,6);
    }
    windowBox(a,m,g,-.75,1.89,z+.06,.82,1.03);
    // Vented drying rack with pale wheels on edge and a pair of milk churns.
    a.block(g,m.body,'#423d31',.80,1.68,z+.087,1.14,1.28,.11);
    for(const level of [1.10,1.60,2.18]){
      a.block(g,m.body,'#aa8559',.8,level,z+.24,1.24,.085,.36);
      if(level<2)for(const x of [.49,.83,1.10]){
        a.spindle(g,m.body,'#d2ab65',v(x,level+.065,z+.24),v(x,level+.19,z+.24),.13,.128,12);
        a.spindle(g,m.body,'#bf9253',v(x,level+.152,z+.24),v(x,level+.168,z+.24),.131,.130,12);
      }
    }
    a.block(g,m.body,'#8e7552',0,.42,z+.39,w+.12,.15,.80);
    for(const x of [-1.44,-1.15]){
      a.spindle(g,m.brass,'#9a9e91',v(x,.51,z+.53),v(x,.88,z+.53),.13,.105,10);
      a.spindle(g,m.brass,'#bab8a6',v(x,.88,z+.53),v(x,.95,z+.53),.11,.075,10);
    }
    roof(a,m,g,w,d,h,1.54,['#755e50','#886755','#786958','#93765d']);
    for(const x of [-.55,-.38,.38,.55])a.block(g,m.body,'#514533',x,h+.43,z+.027,.067,.24,.055);
    a.block(g,m.body,'#837969',-.93,h+.97,-.63,.42,1.57,.45);
    a.block(g,m.body,'#54514b',-.93,h+1.79,-.63,.54,.13,.58);
    switchback(a,m,g,-.74,d,-2.54,4.32);
  }
  function mapAtelier(a,m,g){
    const w=3.45,d=2.8,h=3.12,z=d*.5;
    cellar(a,m,g,w,d,.93);
    a.block(g,m.wall,'#c8b491',0,h*.5,0,w,h,d);
    for(const side of [-1,1]){
      a.block(g,m.body,'#685842',side*(w*.5-.06),h*.50,z+.025,.14,h,.14);
      a.spindle(g,m.body,'#846849',v(side*(w*.5-.14),h-.65,z+.09),v(side*(w*.5-.77),h-.1,z+.09),.071,.062,6);
    }
    windowBox(a,m,g,-.42,1.78,z,1.47,1.23,false);
    // A framed lake survey; nested contour lines, a cobalt inlet and a brass compass rose.
    a.block(g,m.body,'#526860',.95,1.76,z+.055,.95,1.31,.13);
    a.block(g,m.body,'#dccea9',.95,1.76,z+.138,.80,1.16,.055);
    const chartZ=z+.176;
    for(let ring=0;ring<3;ring++){
      let last;
      for(let j=0;j<=15;j++){
        const t=j*TAU/15,r=.94+.15*Math.sin(t*3+.5)+.09*Math.cos(t*2);
        const point=v(.87+Math.cos(t)*(.26-.061*ring)*r,1.82+Math.sin(t)*(.37-.079*ring)*r,chartZ);
        if(last)a.spindle(g,m.body,'#8e9270',last,point,.007,.007,5);
        last=point;
      }
    }
    const inlet=[[.65,1.29],[.72,1.45],[.90,1.52],[.99,1.69],[1.12,1.74],[1.20,1.91]];
    for(let i=1;i<inlet.length;i++)a.spindle(g,m.body,'#698b9a',v(...inlet[i-1],chartZ+.006),v(...inlet[i],chartZ+.006),.012,.012,6);
    a.tri(g,m.brass,'#af874e',v(1.18,1.45,chartZ+.01),v(1.23,1.46,chartZ+.01),v(1.23,1.60,chartZ+.01));
    for(const y of [1.17,2.35])a.spindle(g,m.body,'#826649',v(.50,y,chartZ),v(1.40,y,chartZ),.026,.026,7);
    // Map table under the front light; one open sheet and a rolled survey.
    a.block(g,m.body,'#785e43',-.47,1.03,z+.38,1.70,.12,.66);
    for(const x of [-1.16,.20])a.block(g,m.body,'#76604b',x,.56,z+.57,.075,.90,.08);
    a.block(g,m.body,'#d8c8a1',-.56,1.099,z+.42,1.13,.018,.48,[0,.07,0]);
    a.spindle(g,m.body,'#bcaa86',v(-1.08,1.15,z+.19),v(-1.11,1.15,z+.65),.047,.043,10);
    a.spindle(g,m.body,'#4c5550',v(-1.42,2.92,z),v(-1.42,2.92,z+.73),.037);
    a.block(g,m.body,'#546d68',-1.42,2.64,z+.52,.082,.45,.45,[.0,0,.0]);
    roof(a,m,g,w,d,h,1.29,['#5a6a6b','#657877','#516569','#6b7875']);
    // A glazed uphill roof monitor facing the lake makes the survey studio legible in silhouette.
    const lantern=group(g,'Northlight lantern',0,h+1.31,-.10);
    a.block(lantern,m.body,'#665e53',0,.20,0,.98,.43,.86);
    for(const x of [-.31,0,.31])a.block(lantern,m.panes,'#a9b6a8',x,.22,.445,.248,.26,.027);
    roof(a,m,lantern,.98,.86,.44,.25,['#586560','#657370']);
    switchback(a,m,g,.93,d,2.49,4.52);
  }
  function boatyard(a,m,g){
    // An unfinished rowing skiff: the bent keel and seven open frames sit on trestles.
    const bed=(x,z)=>grade(a,g,x,z);
    const base=Math.max(bed(-.9,0),bed(.9,0))+.58;
    for(const x of [-.78,.78]){
      for(const side of [-1,1])a.spindle(g,m.body,'#77634d',v(x,bed(x,side*.56)-.05,side*.56),v(x,base+.02,side*.20),.068,.055,6);
      a.block(g,m.body,'#947654',x,base,0,.18,.12,.92);
    }
    const keel=[];
    for(let i=0;i<9;i++){
      const u=i/4-1,x=u*1.45,z=.38*(1-u*u),y=base+.09+.24*u*u;
      keel.push(v(x,y,0));
      if(i)a.spindle(g,m.body,'#8e6542',keel[i-1],keel[i],.036,.036,7);
      for(const side of [-1,1]){
        const mid=v(x,y+.10,side*z*.78),rail=v(x,y+.35,side*z);
        a.spindle(g,m.body,'#b89867',v(x,y,0),mid,.037,.031,7);
        a.spindle(g,m.body,'#bd9b6d',mid,rail,.031,.033,7);
        if(i){
          const prev=(i-1)/4-1;
          a.spindle(g,m.body,'#85674c',v(prev*1.45,base+.44+.24*prev*prev,side*.38*(1-prev*prev)),rail,.033,.033,7);
        }
      }
    }
    for(let i=0;i<2;i++){
      const z=.8+i*.15,level=bed(0,z)+.07;
      a.spindle(g,m.body,'#ac8154',v(-.91,level+.04,z),v(.55,level+.05,z+.05),.027,.032,7);
      a.orb(g,m.body,'#a27b54',.74,level+.05,z+.055,.32,.038,.079);
    }
    const bx=-.2,bz=-1.26,level=bed(bx,bz)+.46;
    for(const x of [bx-.62,bx+.62])a.block(g,m.body,'#6f6251',x,(level+bed(x,bz))*.5,bz,.145,level-bed(x,bz)+.09,.39);
    for(const z of [bz-.09,bz+.09])a.block(g,m.body,'#a0805c',bx,level,z,1.78,.09,.161);
  }

  function kiosk(a,m,g){
    const w=1.9,d=1.55,h=2.02,red='#8c4140';
    a.block(g,m.body,'#79664f',0,.14,0,w+.2,.26,d+.28);
    // The kiosk straddles the sloping bank. Bearers run down to the sampled
    // terrain, leaving the elevated half of the timber deck visibly supported.
    const stakes=[];
    g.updateWorldMatrix(true,false);
    for(const x of [-.84,.84])for(const z of [-.67,.67]){
      const p=g.localToWorld(v(x,0,z)),bottom=Math.min(-.20,(a.world.groundAt(p.x,p.z)??-1.10)-p.y-.12);
      a.spindle(g,m.body,'#59483b',v(x,bottom,z),v(x,.14,z),.094,.11,8);
      stakes.push(bottom);
    }
    for(const x of [-.84,.84])a.block(g,m.body,'#66513b',x,-.02,0,.18,.18,d+.25);
    for(const [side,i] of [[-.84,0],[.84,2]])if(Math.min(stakes[i],stakes[i+1])<-.5){
      a.spindle(g,m.body,'#705842',v(side,Math.max(stakes[i]+.09,-1.32),-.64),v(side,-.035,.64),.048,.055,6);
      a.spindle(g,m.body,'#705842',v(side,Math.max(stakes[i+1]+.07,-1.26),.64),v(side,-.035,-.64),.053,.050,6);
    }
    a.block(g,m.body,'#80543d',0,.94,-d*.44,w-.07,1.63,.13);
    for(let i=0;i<11;i++)a.block(g,m.body,grainColors[i%5],(i-5)*.17,.56,d*.44,.164,.76,.10);
    for(const x of [-w*.48,w*.48])for(const z of [-d*.45,d*.45])a.block(g,m.body,'#584738',x,1.1,z,.13,h,.13);
    a.block(g,m.body,'#9b7653',0,.99,d*.45,w+.32,.14,.49);
    a.block(g,m.body,red,0,h-.18,d*.50,w+.17,.23,.10);
    a.block(g,m.panes,'#b88c55',0,1.38,-d*.35,.81,.61,.08);
    windowGlow(a,m,g,0,1.38,-d*.44+.073,.81,.61);
    for(const cx of [-.52,.52]){
      a.spindle(g,m.brass,'#84603c',v(cx,1.055,d*.45),v(cx,1.26,d*.45),.14,.205,12);
      for(let i=0;i<8;i++)a.orb(g,m.body,i%2?'#997246':'#68432c',cx+Math.cos(i)*.11,1.265,d*.45+Math.sin(i)*.10,.065,.048,.058);
    }
    roof(a,m,g,w,d,h,.69,['#7f4940','#975141','#9c5943']);
    const wreath=group(g,'Advent wreath and garland',0,2.23,d*.5+.12);
    for(let i=0;i<18;i++){
      const t=TAU*i/18, cx=.24*Math.cos(t),cy=.24*Math.sin(t);
      a.orb(wreath,m.body,i%2?'#335541':'#2e4838',cx,cy,0,.108,.062,.060,[0,0,t+1.13]);
      if(i%3===0)a.orb(wreath,m.body,'#ac4140',cx,cy,.064,.037,.040,.034);
    }
    a.tri(wreath,m.body,'#994537',v(0,-.17,.072),v(-.155,-.14,.08),v(-.115,-.31,.068));
    a.tri(wreath,m.body,'#833c30',v(0,-.17,.072),v(.115,-.31,.068),v(.155,-.14,.08));
    a.orb(wreath,m.brass,'#d1a963',0,-.197,.09,.045,.054,.036);
    let last;
    for(let i=0;i<=14;i++){
      const t=i/14, hook=v((t-.5)*1.96,-.36-.12*Math.sin(t*Math.PI),.025);
      if(last)a.spindle(wreath,m.body,'#41463b',last,hook,.015,.015,5);
      if(i%2===0)a.orb(wreath,m.bulbs,'#f1ca85',hook.x,hook.y-.026,hook.z,.031,.042,.031);
      last=hook;
    }
    return wreath;
  }

  function softLights(world,group,label,positions,sizes,fire=false){
    const geo=world._geo(new T.BufferGeometry());
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('diameter',new T.Float32BufferAttribute(sizes,1));
    geo.setAttribute('seed',new T.Float32BufferAttribute(sizes.map((_,i)=>(.119+i*.6180339)%1),1));
    const uniforms={tick:{value:0},brightness:{value:0},focal:{value:550},sparks:{value:fire?1:0}};
    const mat=world._mat(new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,vertexShader:`
        attribute float diameter; attribute float seed;
        uniform float tick,brightness,focal,sparks; varying float glow;
        void main(){
          vec3 centre=position; float phase=fract(seed+tick*(.24+.20*fract(seed*18.)));
          if(sparks>.5){
            centre.y+=phase*(1.14+.51*seed); centre.x+=phase*phase*.33+sin(seed*27.+phase*4.2)*.085;
            centre.z+=sin(seed*19.+phase*3.2)*phase*.065;
          }
          glow=brightness*(sparks>.5?smoothstep(0.,.12,phase)*(1.-smoothstep(.50,1.,phase)):1.);
          vec4 mv=modelViewMatrix*vec4(centre,1.); mv.z+=sparks>.5?.025:.075;
          gl_Position=projectionMatrix*mv; gl_PointSize=clamp(focal*diameter/max(1.,-mv.z),1.,65.);
        }`,fragmentShader:`
        varying float glow; uniform float sparks;
        void main(){
          vec2 uv=gl_PointCoord*2.-1.;float r=dot(uv,uv);
          if(r>=1.)discard;
          float halo=exp(-r*4.5)*(1.-r);
          vec3 tint=mix(vec3(1.,.40,.10),vec3(1.,.30,.055),sparks);
          gl_FragColor=vec4(tint,glow*halo);
        }`}));
    mat.name=label;const points=new T.Points(geo,mat);points.name=label+' (web only)';
    points.renderOrder=11;points.userData.harborRenderOnly=true;
    if(fire){geo.computeBoundingSphere();geo.boundingSphere.radius+=2;}
    group.add(points);return points;
  }
  function makeTree(a,m,base){
    const scale=1.17;
    const greens=['#355950','#3d6254','#446857'];
    a.spindle(base,m.body,'#69503b',v(0,-.10,0),v(0,4.65,0),.16,.028);
    // Overlapping boughs share a continuous radial normal field. The outline
    // keeps its scallops in silhouette as snow settles into one mass per tier.
    for(let tier=0;tier<8;tier++){
      const y=.72+tier*.49,radius=(1.52-tier*.187)*scale;
      const center=v(0,y-.49,0),n=16,phase=tier*1.39;
      const point=(j,r,height)=>v(Math.cos(phase+TAU*j/n)*r,height,Math.sin(phase+TAU*j/n)*r);
      const apex=v(0,y+(tier===7?.64:.99),0);
      for(let j=0;j<n;j++){
        const shoulder=k=>point(k,radius*(k%2?.66:.71),y+.28);
        const hem=k=>point(k,radius*(k%2?.88:1.),y+(k%2?.06:-.105));
        const a0=shoulder(j),a1=shoulder(j+1),b0=hem(j),b1=hem(j+1);
        const ink=greens[tier%3];
        a.tri(base,m.pine,ink,apex,a1,a0,center);
        a.tri(base,m.pine,ink,a0,a1,b1,center);
        a.tri(base,m.pine,ink,a0,b1,b0,center);
        a.tri(base,m.pine,'#334f46',b0,b1,center);
      }
    }
    const decor=group(base,'Advent Lights & Ornaments');
    const dots=[],diameters=[];let last;
    for(let i=0;i<=124;i++){
      const t=i/124,y=.69+t*3.65,angle=.60+t*TAU*5.4,rad=(1.49-t*1.3)*scale;
      const bulb=v(Math.cos(angle)*rad,y-.052*Math.sin(i*.87)**2,Math.sin(angle)*rad);
      if(last)a.spindle(decor,m.body,'#394a3d',last,bulb,.013,.013,5);
      if(i%2===0){
        a.orb(decor,m.bulbs,'#efbc76',bulb.x,bulb.y-.035,bulb.z,.045,.058,.045);
        dots.push(bulb.x,bulb.y-.035,bulb.z);diameters.push(.30);
      }
      if(i%5===2){
        a.spindle(decor,m.brass,'#bc9756',bulb,bulb.clone().add(v(0,-.13,0)),.012);
        a.orb(decor,m.brass,['#952e33','#a78048','#ba5540'][i%3],bulb.x,bulb.y-.18,bulb.z,.107,.124,.107);
      }
      last=bulb;
    }
    const star=group(decor,'Hammered brass star',0,4.72,0,.06);
    for(let i=0;i<10;i++){
      const a1=Math.PI*.5+i*Math.PI/5,a2=a1+Math.PI/5,r=i%2?.175:.40,r2=i%2?.40:.175;
      const p=v(Math.cos(a1)*r,Math.sin(a1)*r,0),q=v(Math.cos(a2)*r2,Math.sin(a2)*r2,0);
      a.tri(star,m.bulbs,i%2?'#ffca73':'#f9df9f',p,q,v(0,0,.105));
      a.tri(star,m.brass,'#b39049',q,p,v(0,0,-.105));
    }
    for(let i=0;i<4;i++){
      const angle=i*1.78,x=.60*Math.cos(angle),z=.62*Math.sin(angle);
      a.block(decor,m.body,i%2?'#a44740':'#627d68',x,.21,z,.44,.38,.35,[0,angle,0]);
      a.block(decor,m.brass,'#bc9857',x,.405,z,.09,.016,.36,[0,angle,0]);
    }
    return {decor,halo:softLights(a.world,decor,'Gold lamp halation',dots,diameters)};
  }

  function hearth(a,m,g){
    const rng=generator(9874);
    a.spindle(g,m.body,'#413a33',v(0,-.17,0),v(0,.085,0),.72,.72,23);
    for(let i=0;i<12;i++){
      const ang=TAU*i/12;
      a.orb(g,m.body,stones[i%5],Math.cos(ang)*.67,.15,Math.sin(ang)*.67,.22,.17+rng()*.055,.19,[.1,ang+.18,.04]);
    }
    for(let i=0;i<5;i++){
      const ang=i*1.86;
      a.spindle(g,m.body,i%2?'#48372b':'#644f40',v(-Math.cos(ang)*.52,.16,Math.sin(ang)*.53),v(Math.cos(ang)*.47,.25,-Math.sin(ang)*.46),.104,.09,7);
    }
    // Individually tapered flame ribbons share a single draw for each temperature.
    const flames=group(g,'Dancing fire & embers');
    for(let i=0;i<15;i++){
      const theta=rng()*TAU,rr=Math.sqrt(rng())*.35,x=Math.cos(theta)*rr,z=Math.sin(theta)*rr;
      const radius=(.095+rng()*.12)*(i%3?1:.74),h=(1-rr)*(.52+.64*rng())*(i%3?1:.59);
      const mtl=i%3?m.fire:m.heart, c=i%3?'#e89439':'#ffda76';
      const tip=v(x+.16*Math.sin(theta),.25+h,z+.055);
      for(let j=0;j<7;j++){
        const t=j*TAU/7,u=(j+1)*TAU/7;
        const a0=v(x+radius*Math.cos(t),.24,z+radius*Math.sin(t)),b0=v(x+radius*Math.cos(u),.24,z+radius*Math.sin(u));
        const a1=v(x+radius*.62*Math.cos(t)-.07,.26+h*.49,z+radius*.62*Math.sin(t)),b1=v(x+radius*.62*Math.cos(u)-.07,.26+h*.49,z+radius*.62*Math.sin(u));
        a.tri(flames,mtl,c,a0,a1,b0);a.tri(flames,mtl,c,b0,a1,b1);a.tri(flames,mtl,c,a1,tip,b1);
      }
    }
    for(let i=0;i<19;i++){const angle=rng()*TAU,r=rng()*.48;a.orb(flames,m.fire,'#ce5326',Math.cos(angle)*r,.15,Math.sin(angle)*r,.046,.027,.048);}
    const sparkPos=[],sparkSize=[];
    for(let i=0;i<15;i++){sparkPos.push((rng()-.5)*.58,.58+rng()*.21,(rng()-.5)*.53);sparkSize.push(.049+rng()*.061);}
    const embers=softLights(a.world,g,'Drifting sparks',sparkPos,sparkSize,true);
    // The ground uses a baked landscape shader. Place the soft pool on its
    // sampled surface so firelight also reaches snow and the edge of the bank.
    const poolGeo=a.world._geo(new T.BufferGeometry()),poolPos=[],poolColor=[],idx=[];
    const rings=9,segments=32,falloff=new T.Color('#ff8e43').convertSRGBToLinear();
    for(let ring=0;ring<=rings;ring++)for(let j=0;j<segments;j++){
      const f=ring/rings,r=f*1.78,angle=j*TAU/segments,x=Math.cos(angle)*r,z=Math.sin(angle)*r;
      const h=(a.world.groundAt(x+g.position.x,z+g.position.z)??g.position.y)-g.position.y;
      poolPos.push(x,h+.024,z);
      const heat=(1-f)*(1-f)*Math.max(0,1+Math.min(0,h)*4.5);
      poolColor.push(falloff.r*heat,falloff.g*heat,falloff.b*heat);
      if(ring<rings){
        const k=ring*segments+j,next=ring*segments+(j+1)%segments;
        idx.push(k,next,k+segments,next,next+segments,k+segments);
      }
    }
    poolGeo.setAttribute('position',new T.Float32BufferAttribute(poolPos,3));
    poolGeo.setAttribute('color',new T.Float32BufferAttribute(poolColor,3));poolGeo.setIndex(idx);
    const glowMat=a.world._mat(new T.MeshBasicMaterial({vertexColors:true,depthWrite:false,transparent:true,
      blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,toneMapped:false}));
    glowMat.name='Firelight on ground';const pool=new T.Mesh(poolGeo,glowMat);
    pool.name='Projected hearth bounce (web only)';pool.userData.harborRenderOnly=true;pool.renderOrder=2;g.add(pool);
    const lamp=new T.PointLight(0xffa051,.9,6.2,1.5);lamp.name='Hearth lantern bounce';lamp.position.set(0,1.13,0);g.add(lamp);
    return {flames,lamp,pool,embers};
  }
  window.HarborSquare=class HarborSquare{
    constructor(world){
      this.world=world;
      const g=this.group=group(world.scene,'Advent Quay'),a=new Joinery(world),m=this.materials=finishes(world);
      const site=(name,x,z,angle=0)=>{
        const building=group(g,name,x,world.groundAt(x,z)??2,z,angle);
        building.updateWorldMatrix(true,false);
        return building;
      };
      chalet(a,m,site('Saffron Bakery',-25.8,-3.4,.23),true);
      chalet(a,m,site('Montbrun Guesthouse',17.15,-9.30,-.20),false);
      const dairy=site('Fromagerie du Col',-14,-16.95,.20);
      const atelier=site('Cartographer Atelier',6.25,-17.17,-.18);
      const yard=site('Shore oarwright bench',21.65,2.83,-.25);
      for(const place of [dairy,atelier,yard])place.userData.harborStreet=true;
      settleTerrace(world,dairy);settleTerrace(world,atelier);
      world.terrainMesh.geometry.computeVertexNormals();
      cheeseLoft(a,m,dairy);mapAtelier(a,m,atelier);
      boatyard(a,m,yard);
      this.wreath=kiosk(a,m,site('Chestnut Kiosk',.24,-5.45,.18));
      const tree=site('Advent Spruce',.60,-2.78,-.16);
      // The tree sits in a stone curb on the lip above the stream.
      a.spindle(tree,m.body,'#7d776a',v(0,-.35,0),v(0,.08,0),.91,.91,12);
      const spruce=makeTree(a,m,tree);this.decor=spruce.decor;this.halo=spruce.halo;
      const brazier=site('Quayside Hearth',.67,-.07);
      this.fire=hearth(a,m,brazier);
      a.close();
      for(const [building,id] of [[dairy,'dairy'],[atelier,'atelier']]){
        building.traverse(mesh=>{if(mesh.isMesh&&!mesh.material.transparent)world._pick(mesh,id);});
      }
      this.update(0,'winter',18);
    }
    update(t,season,hour){
      const darkness=this.world.weather?._state?.night??clamp((Math.abs(hour-12)-5.15)/2.2);
      const glow=clamp(darkness);
      this.decor.visible=this.wreath.visible=season==='winter';
      this.materials.bulbs.emissiveIntensity=.16+glow*1.5;
      this.materials.panes.emissiveIntensity=.03+glow*1.72;
      this.materials.spill.opacity=.37*glow;
      const burning=glow>.085;
      const phase=t*5.4, flicker=.83+.09*Math.sin(phase)+.06*Math.sin(phase*1.73+.8)+.035*Math.sin(phase*3.13);
      this.fire.flames.visible=burning;this.fire.flames.scale.set(1.05-.08*flicker,.79+.38*flicker,1.02);
      this.fire.flames.rotation.y=.06*Math.sin(phase*.37);
      this.fire.lamp.intensity=burning?1.06*glow*flicker:0;
      this.fire.pool.visible=burning;this.fire.pool.material.opacity=.37*glow*flicker;
      this.fire.embers.visible=burning;
      const focal=this.world.renderer.domElement.height*.5/Math.tan(this.world.camera.fov*Math.PI/360);
      for(const dots of [this.halo,this.fire.embers])dots.material.uniforms.focal.value=focal;
      this.halo.material.uniforms.brightness.value=.36*glow;
      this.fire.embers.material.uniforms.tick.value=t;
      this.fire.embers.material.uniforms.brightness.value=.86*glow;
    }
  };
})();
