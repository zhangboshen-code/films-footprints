/* Opaque cel paint for the four people in the harbour. Rest-space pen marks
   and byte-sized part IDs survive both the body animation and the cloth solve. */
(() => {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  const scenes = new WeakMap();
  const P = (x,y,z) => new T.Vector3(x,y,z);
  const pigment = hex => new T.Color(hex).convertSRGBToLinear();
  const paints = {
    marine: [0x4d8485,0x38546e,0x333b52],
    lake: [0x547c9b,0x455573,0x333649],
    sage: [0x91a575,0x586e71,0x3b4a56],
    ochre: [0xe2ae64,0xac817a,0x765963],
    red: [0xd76b4e,0x935567,0x643c53],
    linen: [0xebd4a7,0xabacac,0x747e8b],
    skin: [0xedb28a,0xbf8585,0x98666c],
    chestnut: [0x795744,0x56465c,0x423b4c],
    navy: [0x526375,0x424c66,0x32364d],
    ink: [0x453b45,0x353347,0x2c2b37]
  };
  for (const key in paints) paints[key] = paints[key].map(pigment);

  function forScene(scene) {
    let state = scenes.get(scene);
    if (state) return state;
    const material = new T.ShaderMaterial({
      name:'Courier / opaque cel pigments', vertexColors:true, side:T.DoubleSide,
      blending:T.NoBlending, depthWrite:true, extensions:{derivatives:true},
      uniforms:{
        key:{value:P(-.6,.72,.4)}, keyTint:{value:new T.Color(1,1,1)},
        night:{value:0}, fogColor:{value:new T.Color()}, fogDensity:{value:.004},
        fogNear:{value:0}, fogFar:{value:300}
      },fog:true,
      vertexShader:`
        attribute vec3 coolPaint,foldPaint;
        attribute vec3 pen;
        varying vec3 lightPigment,shadowPigment,deepPigment,strokes,viewNormal;
        #include <fog_pars_vertex>
        void main(){
          lightPigment=color;shadowPigment=coolPaint;deepPigment=foldPaint;strokes=pen;
          viewNormal=normalMatrix*normal;
          vec4 mvPosition=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader:`
        uniform vec3 key,keyTint;
        uniform float night;
        varying vec3 lightPigment,shadowPigment,deepPigment,strokes,viewNormal;
        #include <fog_pars_fragment>
        void main(){
          vec3 n=normalize(viewNormal)*(gl_FrontFacing?1.:-1.);
          float tucked=smoothstep(.34,.76,strokes.y);
          float ndl=dot(n,mat3(viewMatrix)*key)-1.08*tucked;
          float width=clamp(.65*fwidth(ndl),.008,.095);
          float lambert=smoothstep(.14-width,.14+width,ndl);
          float cavity=ndl-strokes.y;
          float fold=smoothstep(-.58-width,-.58+width,cavity);
          vec3 fill=mix(mix(deepPigment,shadowPigment,fold),lightPigment,lambert);
          float period=max(fwidth(strokes.x),.001);
          float pixelLine=abs(fract(strokes.x+.5)-.5);
          float line=1.-smoothstep(.040-period*.48,.040+period*.48,pixelLine);
          float ink=line*(1.-smoothstep(.20,.43,period))*(1.-lambert)*mix(.26,.45,1.-fold);
          fill=mix(fill,fill*vec3(.20,.14,.15),ink);
          fill*=mix(vec3(1.),keyTint,.3)*mix(vec3(1.),vec3(.44,.51,.66),night);
          gl_FragColor=vec4(fill,1.);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <encodings_fragment>
          gl_FragColor.a=strokes.z*(1./255.);
        }`
    });
    material.userData.harborCel=true;
    state={material,capes:[],wind:.5};
    scenes.set(scene,state);
    return state;
  }

  // One draw per rigid assembly. Positions, paint and IDs are all per vertex,
  // so the two sleeves, for instance, can share a program and stay distinct.
  class Plate {
    constructor(first) {
      this.first=first; this.next=first;
      this.position=[];this.normal=[];this.color=[];this.coolPaint=[];this.foldPaint=[];this.pen=[];
    }
    add(geo,matrix,which,crease=0) {
      const [bright,shade,fold]=paints[which];
      const pos=geo.attributes.position,nor=geo.attributes.normal,idx=geo.index;
      const p=P(0,0,0),n=P(0,1,0),normalMatrix=new T.Matrix3().getNormalMatrix(matrix);
      const id=this.next++;
      for(let j=0;j<(idx?idx.count:pos.count);j++){
        const i=idx?idx.getX(j):j;
        p.fromBufferAttribute(pos,i).applyMatrix4(matrix);
        n.fromBufferAttribute(nor,i).applyNormalMatrix(normalMatrix);
        this.position.push(p.x,p.y,p.z);this.normal.push(n.x,n.y,n.z);
        this.color.push(bright.r,bright.g,bright.b);this.coolPaint.push(shade.r,shade.g,shade.b);
        this.foldPaint.push(fold.r,fold.g,fold.b);
        this.pen.push((p.x*.64+p.z*.52+p.y*1.18)*30+id*.211,crease,id);
      }
    }
    geometry(){
      const g=new T.BufferGeometry();
      for(const key of ['position','normal','color','coolPaint','foldPaint','pen']){
        g.setAttribute(key,new T.Float32BufferAttribute(this[key],3));
      }
      g.computeBoundingSphere();return g;
    }
  }

  // Pinned shoulder yoke, stretch and shear constraints, two-step bend links
  // and a rounded back collider. Physics is integrated at 60 Hz on all displays.
  class Cape {
    constructor(material,id,paint,{width,length,depth,shoulder,back}) {
      this.back=back;this.depth=depth;this.shoulder=shoulder;this.length=length;
      this.width=width;this.columns=11;this.rows=9;this.clock=0;this.carry=0;
      const count=this.columns*this.rows, size=count*3;
      const g=new T.BufferGeometry(), current=new Float32Array(size);
      const pen=new Float32Array(size),colours=paints[paint].map(()=>new Float32Array(size));
      const indices=[];
      for(let y=0;y<this.rows;y++)for(let x=0;x<this.columns;x++){
        const i=y*this.columns+x, f=y/(this.rows-1),u=x/(this.columns-1)*2-1;
        const ridge=Math.cos(u*Math.PI*2.1);
        const drape=length*(1-.18*Math.abs(u)+.045*Math.cos(4.1*u));
        current[i*3]=u*width*(1+f*.27);
        current[i*3+1]=shoulder+.055*(1-u*u)-drape*f;
        current[i*3+2]=back*(depth*(1-u*u*.72)+f*(depth*.80+.046*ridge));
        for(let c=0;c<3;c++)paints[paint][c].toArray(colours[c],3*i);
        const tuck=.15+.94*Math.max(0,-ridge)*(.30+.70*f);
        pen.set([34*(current[i*3]*.76+current[i*3+1]*.95),tuck,id],3*i);
        if(x+1<this.columns&&y+1<this.rows){
          const a=i,b=a+1,c=a+this.columns,d=c+1;
          if(back>0)indices.push(a,c,b,b,c,d);else indices.push(a,b,c,b,d,c);
        }
      }
      g.setAttribute('position',new T.BufferAttribute(current,3).setUsage(T.DynamicDrawUsage));
      g.setAttribute('pen',new T.BufferAttribute(pen,3));
      for(let c=0;c<3;c++)g.setAttribute(['color','coolPaint','foldPaint'][c],new T.BufferAttribute(colours[c],3));
      g.setIndex(indices);g.computeVertexNormals();g.attributes.normal.setUsage(T.DynamicDrawUsage);
      g.computeBoundingSphere();g.boundingSphere.radius+=.45;
      this.mesh=new T.Mesh(g,material);this.mesh.name='Woven travelling cape';
      this.current=current;this.previous=current.slice();this.rest=current.slice();
      this.links=[];
      const link=(a,b,stiff)=>{
        const stretch=Math.hypot(current[a]-current[b],current[a+1]-current[b+1],current[a+2]-current[b+2]);
        this.links.push([a,b,stretch,stiff]);
      };
      for(let y=0;y<this.rows;y++)for(let x=0;x<this.columns;x++){
        const a=(y*this.columns+x)*3,row=this.columns*3;
        if(x+1<this.columns)link(a,a+3,.95);
        if(y+1<this.rows)link(a,a+row,.98);
        if(x+1<this.columns&&y+1<this.rows){link(a,a+row+3,.74);link(a+3,a+row,.74);}
        if(x+2<this.columns)link(a,a+6,.18);
        if(y+2<this.rows)link(a,a+2*row,.22);
      }
    }
    step(dt,wind,yaw,rock=0) {
      this.carry+=Math.min(.08,Math.max(dt,0));
      const h=1/60, row=this.columns*3,p=this.current,q=this.previous,r=this.rest;
      if(this.carry+1e-9<h)return;
      while(this.carry+1e-9>=h){
        this.carry-=h;this.clock+=h;
        const gust=.64+.25*Math.sin(2.7*this.clock)+.17*Math.sin(this.clock*4.8);
        const across=wind*Math.cos(yaw-.6)*gust;
        const along=this.back*(wind*(.96+.5*Math.sin(yaw+.7))*gust+rock);
        for(let i=row;i<p.length;i+=3){
          const loose=Math.floor(i/row)/(this.rows-1);
          const accX=across*9*loose, accY=-5.3, accZ=along*6.4*loose;
          const x=p[i],y=p[i+1],z=p[i+2];
          p[i]+=(x-q[i])*.963+(accX+(r[i]-x)*9)*h*h;
          p[i+1]+=(y-q[i+1])*.963+(accY+(r[i+1]-y)*13)*h*h;
          p[i+2]+=(z-q[i+2])*.96+(accZ+(r[i+2]-z)*11)*h*h;
          q[i]=x;q[i+1]=y;q[i+2]=z;
        }
        for(let it=0;it<4;it++){
          for(const [a,b,length,k] of this.links){
            const wa=a>=row?1:0,wb=b>=row?1:0;if(!(wa+wb))continue;
            const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2];
            const d=Math.sqrt(dx*dx+dy*dy+dz*dz)||.00001;
            const f=(1-length/d)*k/(wa+wb);
            p[a]+=wa*dx*f;p[a+1]+=wa*dy*f;p[a+2]+=wa*dz*f;
            p[b]-=wb*dx*f;p[b+1]-=wb*dy*f;p[b+2]-=wb*dz*f;
          }
          for(let i=row;i<p.length;i+=3){
            const u=p[i]/(this.width*1.09);
            const body=this.depth*Math.sqrt(Math.max(0,1-u*u))+.012;
            if(this.back*p[i+2]<body)p[i+2]=this.back*body;
          }
        }
      }
      const g=this.mesh.geometry;g.attributes.position.needsUpdate=true;g.computeVertexNormals();
    }
  }

  // Closed, sculpted elliptical sections. Varying depth, centre and temple
  // width puts a chin and cheek plane into the silhouette at portrait distance.
  function sections(rings,sides=20){
    const pos=[],tri=[];
    for(let r=0;r<rings.length;r++){
      const [y,x,z,offset=0,bend=0,asym=0]=rings[r];
      for(let i=0;i<sides;i++){
        const a=2*Math.PI*i/sides, sn=Math.sin(a),cs=Math.cos(a);
        pos.push(cs*x+asym,y+bend*(sn*.66+Math.cos(a*2)*.34),sn*z+offset);
        if(r){const j=(i+1)%sides,lo=(r-1)*sides,hi=r*sides;tri.push(lo+i,hi+i,lo+j,lo+j,hi+i,hi+j);}
      }
    }
    for(let i=1;i<sides-1;i++){
      const top=(rings.length-1)*sides;
      tri.push(0,i,i+1,top,top+i+1,top+i);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(tri);g.computeVertexNormals();return g;
  }
  const head=()=>sections([
    [-.17,.047,.061,-.025],[-.148,.095,.094,-.012],[-.073,.136,.124,-.003],
    [.018,.149,.139,0],[.094,.141,.137,.012],[.14,.106,.108,.012],[.157,.045,.055,.012]
  ]);
  const boot=()=>sections([[-.073,.115,.225,-.040],[-.055,.117,.228,-.04],
    [-.007,.114,.218,-.055],[.035,.105,.193,-.044],[.061,.087,.111,.017],[.071,.077,.095,.024]]);
  function paintResident(w,group,index){
    const state=forScene(w.scene),first=128+index*32;
    const plate=new Plate(first),coat=['lake','sage','red'][index];
    const hat=['ochre','red','navy'][index];
    const swatches=['navy','chestnut','navy','chestnut',coat,'skin','skin','skin','ink','ink',hat,hat,'linen',coat,coat,'skin',coat,coat,'skin'];
    for(const [i,part] of [...group.children].entries()){
      part.updateMatrix();
      let replacement;
      if(i===6){
        replacement=head();replacement.rotateY(Math.PI);
        part.scale.setScalar(1);part.updateMatrix();
      }else if(i===1||i===3){
        replacement=boot();replacement.rotateY(Math.PI);
        part.scale.set(.75,1,.71);part.updateMatrix();
      }else if(i===7){
        part.scale.set(.026,.045,.040);part.position.y+=.005;part.updateMatrix();
      }
      plate.add(replacement||part.geometry,part.matrix,swatches[i],i===4||i===5?.29:.08);
      replacement?.dispose();
      group.remove(part);
    }
    const detail=(geo,xyz,scale,roll,paint,fold)=>{
      const m=new T.Matrix4().compose(P(...xyz),new T.Quaternion().setFromEuler(new T.Euler(0,0,roll)),P(...scale));
      plate.add(geo,m,paint,fold);geo.dispose();
    };
    // Soft side locks, cap ribbon, and an asymmetric scarf end distinguish the
    // characters at the scale of the pier without outlines on tiny features.
    const hair=new T.SphereGeometry(1,14,8,0,Math.PI*2,0,Math.PI*.53);
    detail(hair,[0,1.46,-.012],[.15,.16,.142],0,'chestnut',.31);
    detail(new T.CylinderGeometry(.19,.193,.035,14),[0,1.632,.01],[1,1,.9],0,index?'ochre':'red',.16);
    detail(new T.CylinderGeometry(.125,.16,.085,14),[0,1.215,.015],[1,1,.86],.1,index?'linen':'red',.30);
    detail(new T.SphereGeometry(1,8,6),[-.068,1.125,.144],[.045,.11,.021],-.31,index?'linen':'red',.22);
    detail(new T.SphereGeometry(1,10,6),[.006,1.372,.130],[.032,.004,.006],.05,'chestnut',.04);
    for(const side of [-1,1]){
      detail(new T.SphereGeometry(1,10,6),[side*.054,1.499,.139],[.027,.005,.008],side*.12,'chestnut',.06);
    }
    const mesh=new T.Mesh(w._geo(plate.geometry()),state.material);
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.name='Ink and cel / resident';group.add(mesh);
    w.materials.add(state.material);w.harborMotion['resident'+index]=group;
    if(index===0){
      const cape=new Cape(state.material,first+30,'ochre',{width:.208,length:.52,depth:.151,shoulder:1.16,back:-1});
      w._geo(cape.mesh.geometry);group.add(cape.mesh);state.capes.push({cape,group});
    }
  }
  function update(w,dt){
    const state=scenes.get(w.scene);if(!state||!w.sun)return;
    const u=state.material.uniforms,sky=w.weather?.skyUniforms;
    u.key.value.copy(w.sun.position).normalize();u.keyTint.value.copy(w.sun.color);
    u.night.value=sky?.night?.value??0;
    state.wind=.55+Math.min(1.8,sky?.wind?.value??.5)*.72;
    if(!w.reduced.matches)for(const {cape,group} of state.capes)cape.step(dt,state.wind,group.rotation.y);
  }
  window.HarborFigures={forScene,Plate,Cape,paintResident,update,sections,head,boot};
})();
