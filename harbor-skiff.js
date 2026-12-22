/* A clinker-built postal skiff, its oars and the marks they leave on the lake. */
(() => {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const up = V(0, 1, 0);
  const TAU = Math.PI * 2, clamp = (x,a=0,b=1) => Math.max(a,Math.min(b,x));
  const smooth = x => { x=clamp(x); return x*x*(3-2*x); };

  function surfaceMaterial(kind) {
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    material.name=kind==='hull'?'Broad painted strakes':'Oiled ash / oars';
    return material;
  }

  // Each rigid assembly is one draw call. Brush colours stay in linear light.
  class Assembly {
    constructor() { this.positions = []; this.normals = []; this.colors = []; }
    part(geometry, color, position, rotation) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      if (!g.attributes.normal) g.computeVertexNormals();
      if (rotation) g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(rotation));
      if (position) g.translate(position.x, position.y, position.z);
      const pos = g.attributes.position, normal = g.attributes.normal;
      const paint = new T.Color(color).convertSRGBToLinear();
      for (let i = 0; i < pos.count; i++) {
        this.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        this.colors.push(paint.r, paint.g, paint.b);
      }
      if (g !== geometry) g.dispose();
      geometry.dispose();
    }
    box(x,y,z,w,h,d,color,angle = 0) {
      this.part(new T.BoxGeometry(w,h,d),color,V(x,y,z),new T.Quaternion().setFromAxisAngle(up,angle));
    }
    cylinder(x,y,z,top,bottom,h,color,sides = 12) {
      this.part(new T.CylinderGeometry(top,bottom,h,sides),color,V(x,y,z));
    }
    spar(a,b,top,bottom,color,sides=8) {
      const delta = b.clone().sub(a);
      this.part(new T.CylinderGeometry(top,bottom,delta.length(),sides),color,a.clone().lerp(b,.5),
        new T.Quaternion().setFromUnitVectors(up,delta.normalize()));
    }
    face(points, color, flip, lowerShade = 1) {
      const xyz = [];
      const order=flip?[0,2,1,0,3,2]:[0,1,2,0,2,3];
      for (const i of order) xyz.push(...points[i].toArray());
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      const first=this.colors.length;
      this.part(g,color);
      for(let i=0;i<order.length;i++){
        if(order[i]===0||order[i]===3){
          for(let c=0;c<3;c++)this.colors[first+i*3+c]*=lowerShade;
        }
      }
    }
    finish(material) {
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
      g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
      g.computeBoundingSphere();
      const mesh = new T.Mesh(g,material);
      // The town uses a cached shadow map. The water projects this moving hull
      // from its live pose, so the skiff must not leave a silhouette in that cache.
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      return mesh;
    }
  }

  function hull(material) {
    const boat = new Assembly();
    const widths = [.32,.61,.76,.82,.83,.79,.68,.48,.23,.025];
    const lengths = [-2.27,-1.94,-1.35,-.75,-.12,.51,1.08,1.61,2.05,2.34];
    const paints = [0x285451,0x397878,0xc1533d,0xf2dbaf,0xffe8b5];
    const bands = [[.42,-.13],[.68,.028],[.89,.205],[.98,.26],[1,.49],[1.02,.54]];
    const point = (i,b,side) => {
      const [width,height] = bands[b];
      return V(side*widths[i]*width,height+.14*Math.pow(Math.abs(lengths[i]/2.34),2.8),lengths[i]);
    };
    for (const side of [-1,1]) {
      for (let i=0; i<widths.length-1; i++) {
        for (let band=0; band<paints.length; band++) {
          boat.face([point(i,band,side),point(i,band+1,side),point(i+1,band+1,side),point(i+1,band,side)],paints[band],side<0,.80);
        }
        boat.spar(point(i,5,side),point(i+1,5,side),.042,.045,0x9f6837);
      }
    }
    for (const i of [0,9]) {
      boat.face([point(i,0,-1),point(i,5,-1),point(i,5,1),point(i,0,1)],0x9b6040,i===9);
    }
    for (let i=1; i<widths.length-1; i++) {
      const z0=lengths[i-1]+.008,z1=lengths[i]-.008;
      const a=widths[i-1]*.71,b=widths[i]*.71;
      boat.face([V(-a,.175,z0),V(-b,.175,z1),V(b,.175,z1),V(a,.175,z0)],i%2?0xba8751:0xc39461,false);
    }
    for (const [z,w] of [[-1.38,1.18],[.60,1.49],[1.13,1.19]]) boat.box(0,.47,z,w,.105,.32,0xca9965);
    // Exposed grain, worn plank edges and small flush fastening heads.
    for(let i=1;i<8;i++)for(const side of [-1,1]){
      const z=(lengths[i-1]+lengths[i])/2,x=side*(widths[i-1]+widths[i])*.27;
      boat.cylinder(x,.18,z,.014,.014,.008,0x655441,6);
      boat.box(x,.183,z,.014,.004,(lengths[i]-lengths[i-1])*.62,0xa77746,.025*side);
    }
    // Tied canvas mailbag and a brass-clasped wooden letter case.
    boat.box(-.15,.47,1.37,.59,.44,.46,0xa05434,-.1);
    boat.box(-.15,.70,1.37,.63,.055,.49,0xc7834c,-.1);
    boat.box(-.16,.56,1.61,.075,.12,.02,0xe4ba65);
    boat.box(-.15,.735,1.37,.33,.012,.19,0xe4ca91,-.15);
    boat.cylinder(.28,.32,.83,.19,.24,.38,0x9baf97,8);
    boat.cylinder(.28,.54,.83,.12,.15,.08,0xd1b785,8);
    for(let turn=0;turn<3;turn++){
      const r=.13+.033*turn;
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
        boat.spar(V(-.22+r*Math.cos(a),.55,-1.38+r*.63*Math.sin(a)),
          V(-.22+r*Math.cos(b),.55,-1.38+r*.63*Math.sin(b)),.012,.012,0x987d55,5);
      }
    }
    for (const side of [-1,1]) {
      boat.cylinder(side*.81,.60,.15,.055,.05,.16,0xba9757,8);
      for (const z of [.74,-1.15]) {
        const x=side*(z>0?.75:.77);
        boat.spar(V(x,.49,z),V(x+side*.075,.23,z+.04),.014,.014,0xa58f68,5);
        boat.cylinder(x+side*.075,.19,z+.04,.065,.054,.22,0x918876,8);
      }
    }
    return boat.finish(material);
  }

  function courier(material) {
    const torso=new CelAssembly(96),legs=new CelAssembly(114),pivot=new T.Group();
    const {sections,head,boot}=window.HarborFigures;
    const oval=(radii)=>new T.SphereGeometry(1,18,10).scale(...radii);
    const tilt=a=>new T.Quaternion().setFromAxisAngle(V(0,0,1),a);
    pivot.position.set(0,.56,.60);
    torso.part(sections([[-.005,.174,.152,.012],[.046,.212,.172,.011],
      [.187,.194,.157],[.328,.223,.17,-.003],[.394,.235,.167],
      [.427,.192,.134],[.446,.113,.103]]),0x346f72);
    torso.part(sections([[-.051,.048,.009],[.035,.060,.011],[.045,.06,.012]]),
      0x64908b,V(-.083,.23,-.145),tilt(-.12));
    torso.part(oval([.029,.105,.021]),0xc7583d,V(-.035,.341,-.15),tilt(-.24));
    torso.part(head(),0xe1ad84,V(0,.568,-.015));
    const hair=sections([[-.078,.136,.126,.014,.037],[-.018,.155,.139,.024,.020],
      [.042,.151,.142,.013],[.105,.09,.09,.012]]);
    // The hairline rises at the forehead; the nape runs down into the scarf.
    const h=hair.attributes.position;
    for(let i=0;i<h.count;i++)if(h.getY(i)<-.008)h.setY(i,h.getY(i)-h.getZ(i)*.52);
    hair.computeVertexNormals();torso.part(hair,0x513e34,V(0,.649,-.003));
    torso.part(oval([.029,.047,.037]),0xc08663,V(0,.556,-.145));
    for(const side of [-1,1]){
      torso.part(oval([.013,.012,.010]),0x483d35,V(side*.057,.600,-.144));
      torso.part(oval([.025,.041,.03]),0xd9a27a,V(side*.141,.566,.002),tilt(side*.14));
      legs.spar(V(side*.13,.56,.60),V(side*.18,.48,.16),.10,.11,0x364860);
      legs.spar(V(side*.18,.48,.16),V(side*.18,.24,-.12),.08,.09,0x364860);
      legs.part(boot().scale(.83,.88,.82),0x584736,V(side*.18,.224,-.132));
    }
    torso.part(sections([[-.036,.137,.117],[0,.148,.123,.004,.007],[.031,.119,.110]]),
      0xae553e,V(0,.435,-.003));
    torso.part(sections([[-.017,.268,.237,0,.027],[-.008,.30,.255,-.009,.034],
      [.005,.30,.255,-.009,.034],[.015,.191,.168,0,.015]]),0xe1bd77,V(0,.709,-.006),tilt(-.033));
    torso.part(sections([[0,.187,.16],[.052,.177,.154,.002],[.112,.145,.134,.005,.013,-.008],
      [.145,.096,.103,.001,.020,-.014],[.128,.068,.072,-.004,.014,-.015]]),0xd9af64,V(0,.709,-.004),tilt(-.033));
    torso.part(sections([[0,.188,.163],[.029,.183,.16,.001]]),0x985542,V(0,.724,-.004),tilt(-.033));
    for(const side of [-1,1])torso.part(oval([.027,.006,.009]),0x513e34,V(side*.056,.622,-.14),tilt(-side*.15));
    torso.part(oval([.034,.004,.009]),0x513e34,V(.006,.509,-.14),tilt(-.06));
    pivot.add(torso.finish(material));
    return {pivot,legs:legs.finish(material)};
  }
  // Keep the rigid boat's existing construction helpers. Actor geometry gets
  // independent pigments and an exact part index before assembly.
  const rowerPigment=new Map([
    [0x346f72,'marine'],[0xc7583d,'red'],[0x64908b,'linen'],
    [0xe1ad84,'skin'],[0x513e34,'chestnut'],[0xc08663,'skin'],
    [0x483d35,'ink'],[0xd9a27a,'skin'],[0x364860,'navy'],
    [0x584736,'chestnut'],[0xae553e,'red'],[0xe1bd77,'ochre'],
    [0xd9af64,'ochre'],[0x985542,'red'],[0x397e7b,'marine'],
    [0xd09b72,'skin'],[0xdba37a,'skin']
  ]);
  class CelAssembly extends Assembly{
    constructor(first){super();this.plate=new window.HarborFigures.Plate(first);}
    part(g,color,offset,rotation){
      const transform=new T.Matrix4().compose(offset||V(0,0,0),rotation||new T.Quaternion(),V(1,1,1));
      const which=rowerPigment.get(color);
      this.plate.add(g,transform,which,which==='marine'||which==='navy'?.33:.09);g.dispose();
    }
    finish(material){return new T.Mesh(this.plate.geometry(),material);}
  }
  function paddle(material, side) {
    const assembly = new Assembly();
    assembly.spar(V(-side*.68,0,0),V(side*1.62,0,0),.030,.042,0xc39762,12);
    assembly.spar(V(-side*.69,0,0),V(-side*.44,0,0),.039,.039,0x805d3d,12);
    const blade=new Assembly();blade.box(0,0,0,.68,.24,.034,0xb77c48);
    blade.box(0,0,-.020,.55,.016,.008,0xd3a271);
    const leaf=blade.finish(material);leaf.position.x=side*1.93;
    const group=new T.Group();group.add(assembly.finish(material),leaf);
    group.position.set(side*.81,.59,.15);group.userData.blade=leaf;
    return group;
  }
  function wake(side) {
    const g = new T.BufferGeometry(), xyz = [], indices = [], fade = [];
    for (let i=0;i<=24;i++) {
      const u=i/24;
      const x=side*(.55+1.12*u+.12*Math.sin(Math.PI*u));
      const z=-1.20-3.3*u;
      const width=.012+.029*Math.sin(Math.PI*u);
      xyz.push(x,0,z,x+side*width,0,z);
      const strength=Math.sin(Math.PI*u); fade.push(strength,strength);
      if(i<24){const n=i*2;indices.push(n,n+1,n+2,n+1,n+3,n+2);}
    }
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('strength',new T.Float32BufferAttribute(fade,1));g.setIndex(indices);
    const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{uAlpha:{value:.4}},
      vertexShader:'attribute float strength; varying float vAlpha; void main(){vAlpha=strength;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:'varying float vAlpha;uniform float uAlpha;void main(){gl_FragColor=vec4(.75,.88,.80,vAlpha*uAlpha);}'});
    return new T.Mesh(g,m);
  }

  window.HarborSkiff = class HarborSkiff {
    constructor(scene, waterY = .32) {
      this.surface = waterY; this.root = new T.Group(); this.boat = new T.Group();
      this.material=surfaceMaterial('wood');this.hullPaint=surfaceMaterial('hull');
      this.pigments=window.HarborFigures.forScene(scene);this.cloth=this.pigments.material;
      this.motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
      this.route=new T.CatmullRomCurve3([[4.2,19.2],[.5,20],[-8,19],[-13,15],[-10,11],[-3,12.2],[2.5,14.8]].map(([x,z])=>V(x,0,z)),true,'centripetal');
      this.route.arcLengthDivisions=512;this.routeLength=this.route.getLength();
      this._point=V(0,0,0);this._tangent=V(0,0,1);this._trailPoint=V(0,0,0);this._trailTangent=V(0,0,1);
      this._direction=V(0,0,1);this._bend=V(0,0,0);this._segment=V(0,0,0);
      this.distance=0;this.speed=0;this.time=0;this.disposed=false;
      this.shell = hull(this.hullPaint); this.shell.userData.valleyId='post';
      const person=courier(this.cloth);this.figure=person.pivot;
      this.cape=new window.HarborFigures.Cape(this.cloth,126,'red',{
        width:.223,length:.44,depth:.218,shoulder:.406,back:1
      });
      this.figure.add(this.cape.mesh);this.figure.name='The lake courier';
      this.oars = [-1,1].map(side=>paddle(this.material,side));
      this.boat.add(this.shell,this.figure,person.legs,...this.oars); this.root.add(this.boat);
      this.arms=[-1,1].map(side=>{
        const first=side<0?120:123;
        const sleeve=new CelAssembly(first),forearm=new CelAssembly(first+1),hand=new CelAssembly(first+2);
        sleeve.part(window.HarborFigures.sections([[-.53,.068,.078],[-.44,.099,.102],[-.18,.103,.093],
          [.28,.079,.077],[.37,.091,.088],[.49,.080,.076]]),0x397e7b);
        forearm.part(window.HarborFigures.sections([[-.51,.043,.046],[-.40,.063,.061],
          [-.12,.066,.062],[.32,.045,.043],[.5,.042,.043]]),0xd09b72);
        hand.part(new T.SphereGeometry(.055,12,8).scale(1.22,1.08,.91),0xdba37a);
        const arm={side,upper:sleeve.finish(this.cloth),lower:forearm.finish(this.cloth),hand:hand.finish(this.cloth),shoulder:V(0,0,0),elbow:V(0,0,0),target:V(0,0,0)};
        this.boat.add(arm.upper,arm.lower,arm.hand);return arm;
      });
      this.wakes=[wake(-1),wake(1)];this.trail=new T.Group();this.trail.position.y=waterY+.024;this.trail.add(...this.wakes);
      this.wakes.forEach(mesh=>{mesh.frustumCulled=false;mesh.geometry.attributes.position.setUsage(T.DynamicDrawUsage);});
      scene.add(this.root,this.trail); this.update(0);
    }
    _route(distance, point, tangent) {
      const u=((distance/this.routeLength)%1+1)%1;
      this.route.getPointAt(u,point);this.route.getTangentAt(u,tangent);
    }
    _link(mesh,a,b) {
      this._segment.copy(b).sub(a);mesh.position.copy(a).lerp(b,.5);
      mesh.scale.y=this._segment.length();mesh.quaternion.setFromUnitVectors(up,this._segment.normalize());
    }
    update(seconds,playInReducedMotion = false) {
      if(this.disposed)return;
      const reduced=this.motion.matches && playInReducedMotion!==true;
      const previousTime=this.time,previousPitch=this.figure.rotation.x;
      if(!reduced&&Number.isFinite(seconds))this.time=Math.max(0,seconds);
      const t=this.time,omega=TAU/3.4,phase=t*omega,cycle=(t/3.4)%1,drive=cycle<.44;
      const portion=drive?cycle/.44:(cycle-.44)/.56,stroke=smooth(portion);
      const sweep=drive?-.53+1.06*stroke:.53-1.06*stroke;
      const immersed=drive?smooth(portion/.12)*(1-smooth((portion-.88)/.12)):0;
      const elevation=-.10-.23*immersed;
      this.speed=reduced?0:.74*(1+.18*Math.sin(phase-.65));
      this.distance=.74*t-.74*.18/omega*(Math.cos(phase-.65)-Math.cos(-.65));
      this._route(this.distance,this._point,this._tangent);
      this.root.position.set(this._point.x,this.surface,this._point.z);
      this.root.rotation.y=Math.atan2(this._tangent.x,this._tangent.z);
      this.boat.position.y=reduced?0:.014*Math.sin(t*1.67);
      this.boat.rotation.z=reduced?0:.010*Math.sin(t*1.14);
      this.boat.rotation.x=reduced?0:.012*Math.sin(phase-.3);
      this.figure.rotation.x=drive?-.36+.53*stroke:.17-.53*stroke;
      const dt=Math.max(0,this.time-previousTime);
      if(dt>0&&!reduced){
        const rock=clamp((this.figure.rotation.x-previousPitch)/Math.max(dt,1/240),-1,1);
        this.cape.step(dt,this.pigments.wind,this.root.rotation.y,.6*rock);
      }
      this.figure.updateMatrix();
      for (let i=0;i<2;i++) {
        const oar=this.oars[i],arm=this.arms[i];
        const side=i===0?-1:1;
        oar.rotation.set(0,side*sweep,side*elevation);oar.updateMatrix();
        // Square the blade during the pull, then feather it flat above water.
        oar.userData.blade.rotation.x=drive?(1-immersed)*Math.PI/2:Math.PI/2;
        arm.shoulder.set(side*.20,.41,0).applyMatrix4(this.figure.matrix);
        arm.target.set(-side*.66,0,0).applyMatrix4(oar.matrix);
        this._direction.copy(arm.target).sub(arm.shoulder);
        const reach=Math.max(.001,this._direction.length()),upper=.38,lower=.38;
        this._direction.divideScalar(reach);
        const along=clamp((upper*upper-lower*lower+reach*reach)/(2*reach),0,upper);
        this._bend.set(side,-.24,.10).addScaledVector(this._direction,-this._bend.dot(this._direction)).normalize();
        arm.elbow.copy(arm.shoulder).addScaledVector(this._direction,along).addScaledVector(this._bend,Math.sqrt(Math.max(0,upper*upper-along*along)));
        this._link(arm.upper,arm.shoulder,arm.elbow);this._link(arm.lower,arm.elbow,arm.target);
        arm.hand.position.copy(arm.target);arm.hand.quaternion.copy(oar.quaternion);
      }
      this.trail.visible=!reduced;
      if(reduced)return;
      // Both edges are offsets from the same path. Sample each tangent just once.
      for(let j=0;j<=24;j++){
        const u=j/24;
        this._route(this.distance-1.65-u*(3.4+this.speed*2.1),this._trailPoint,this._trailTangent);
        for(let i=0;i<2;i++){
          const side=i===0?-1:1,positions=this.wakes[i].geometry.attributes.position;
          const spread=side*(.37+u*.88),width=side*(.014+.032*Math.sin(Math.PI*u));
          const x=this._trailPoint.x+this._trailTangent.z*spread,z=this._trailPoint.z-this._trailTangent.x*spread;
          positions.setXYZ(j*2,x,0,z);positions.setXYZ(j*2+1,x+this._trailTangent.z*width,0,z-this._trailTangent.x*width);
        }
      }
      for(const wakeMesh of this.wakes){
        wakeMesh.geometry.attributes.position.needsUpdate=true;
        wakeMesh.material.uniforms.uAlpha.value=.22+.21*(this.speed/.87);
      }
    }
    dispose() {
      if(this.disposed)return;this.disposed=true;
      this.root.parent?.remove(this.root);this.trail.parent?.remove(this.trail);
      this.root.traverse(object=>object.geometry?.dispose());
      this.wakes.forEach(mesh=>{mesh.geometry.dispose();mesh.material.dispose();});this.material.dispose();this.hullPaint.dispose();
    }
  };
})();
