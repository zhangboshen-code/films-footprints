/* Alpine spruce, rowan and meadow vegetation are grown on the terrain surface. */
(() => {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  const TAU = Math.PI * 2;
  const V = (x,y,z) => new T.Vector3(x,y,z);
  const seed = initial => { let n=initial; return () => ((n=Math.imul(n,1664525)+1013904223|0)>>>0)/4294967296; };
  class TreeMesh {
    constructor() {this.vertices=[]; this.colors=[]; this.softClusters=[]; this.tint=new T.Color();}
    triangle(a,b,c,color,shade=1) {
      this.vertices.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
      this.tint.setHex(color).convertSRGBToLinear().multiplyScalar(shade);
      for(let n=0;n<3;n++)this.colors.push(this.tint.r,this.tint.g,this.tint.b);
    }
    branch(a,b,bottom,top,color) {
      const tangent=b.clone().sub(a).normalize();
      const u=new T.Vector3().crossVectors(tangent,Math.abs(tangent.x)<.8?V(1,0,0):V(0,0,1)).normalize();
      const v=new T.Vector3().crossVectors(tangent,u);
      const ring=(center,index,radius)=>center.clone().addScaledVector(u,Math.cos(index*TAU/6)*radius).addScaledVector(v,Math.sin(index*TAU/6)*radius);
      for(let i=0;i<6;i++){
        const p=ring(a,i,bottom), q=ring(a,i+1,bottom), s=ring(b,i,top), t=ring(b,i+1,top);
        this.triangle(p,q,t,color);this.triangle(p,t,s,color);
      }
    }
    geometry() {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3));
      g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
      g.computeVertexNormals();
      const normal=g.attributes.normal, position=g.attributes.position;
      const radial=V(0,0,0);
      for(const {start,end,center} of this.softClusters)for(let i=start;i<end;i++){
        radial.fromBufferAttribute(position,i).sub(center).normalize();
        normal.setXYZ(i,radial.x,radial.y,radial.z);
      }
      g.computeBoundingSphere();return g;
    }
  }
  function spruce(variant) {
    const tree=new TreeMesh(), rand=seed(1350+variant);
    const green=[0x365d4b,0x426b50,0x375f53][variant];
    tree.branch(V(0,-.18,0),V(.04,3.57,0),.13,.035,0x664f3b);
    // Connected skirts overlap over the trunk. A continuous rim keeps distant
    // firs readable as three masses, even when the camera is travelling.
    for(let k=0;k<3;k++){
      const base=[.57,1.42,2.29][k],radius=[1.09,.82,.53][k],height=[2.14,1.84,1.51][k];
      const center=V(.035*k,base+.18,-.025*k),start=tree.vertices.length/3;
      const tip=V(center.x+.035,base+height,center.z-.04);
      const underside=V(center.x,base+.17,center.z);
      const ring=[],shoulder=[],phase=.34*k+.2*variant;
      for(let j=0;j<11;j++){
        const angle=j*TAU/11+phase;
        const r=radius*(.89+rand()*.14),lift=(j%3===0?.15:0)+rand()*.08;
        const dx=r*Math.cos(angle),dz=r*Math.sin(angle);
        ring.push(V(center.x+dx,base+lift,center.z+dz));
        shoulder.push(V(center.x+dx*.59,base+height*.40+lift*.34,center.z+dz*.59));
      }
      for(let j=0;j<11;j++){
        const n=(j+1)%11,shade=.90+.044*k;
        tree.triangle(underside,ring[j],ring[n],green,shade);
        tree.triangle(ring[j],shoulder[n],ring[n],green,shade);
        tree.triangle(ring[j],shoulder[j],shoulder[n],green,shade);
        tree.triangle(shoulder[j],tip,shoulder[n],green,shade);
      }
      tree.softClusters.push({start,end:tree.vertices.length/3,center});
    }
    return tree.geometry();
  }
  function tuft(tree,center,radius,height,color,rand) {
    const ring=[],middle=[],apex=center.clone().add(V(0,height*.77,0)),bottom=center.clone().add(V(0,-height*.67,0));
    const offset=rand()*TAU;
    for(let j=0;j<7;j++){
      const a=offset+j*TAU/7,r=radius*(.86+.22*rand());
      ring.push(center.clone().add(V(Math.cos(a)*r,-.10*height+rand()*.17*height,Math.sin(a)*r)));
      middle.push(center.clone().add(V(Math.cos(a+.19)*r*.68,.34*height+rand()*.11*height,Math.sin(a+.19)*r*.68)));
    }
    for(let j=0;j<7;j++){
      const n=(j+1)%7,s=1;
      tree.triangle(apex,middle[n],middle[j],color,s);
      tree.triangle(middle[j],middle[n],ring[n],color,s);tree.triangle(middle[j],ring[n],ring[j],color,s);
      tree.triangle(bottom,ring[j],ring[n],color,s);
    }
  }
  // A hand-flocked crown has several connected cushions of foliage, with leaf
  // sprays standing clear of the surface. Keep those tips in the same opaque batch.
  function canopy(tree, center, radius, height, pigment, rand, detail) {
    const lobes=detail ? 6 : 1;
    const phase=rand()*TAU;
    for(let k=0;k<lobes;k++){
      const top=k===lobes-1, a=k*TAU/Math.max(1,lobes-1)+phase;
      const reach=detail ? (top ? .14 : .53+rand()*.09) : 0;
      const elevation=detail ? (top ? .49 : -.21+rand()*.24) : 0;
      const c=V(center.x+Math.cos(a)*radius*reach,
        center.y+elevation*height,center.z+Math.sin(a)*radius*reach);
      const start=tree.vertices.length/3;
      tuft(tree,c,radius*(detail ? .52+rand()*.12 : .86),height*(detail ? .63+.20*rand() : 1.06),pigment,rand);
      tree.softClusters.push({start,end:tree.vertices.length/3,center:c});
    }
  }
  window.makeHarborCrownGeometry=function(){
    const tree=new TreeMesh();
    canopy(tree,V(0,0,0),1,.96,0xf2f4d9,seed(7137),true);
    return tree.geometry();
  };
  window.finishHarborCanopyMaterial=function(material){
    // Every vertex lights from its own lobe center. The original crown tint and
    // seasonal shader can now move one shadow mass across the whole crown.
    material.userData.harborSeasonSurface='crown';
    material.roughness=1;
    material.customProgramCacheKey=()=> 'harbor-crown-gouache-v26';
    return material;
  };
  function rowan() {
    const tree=new TreeMesh(),rand=seed(713);
    tree.branch(V(0,-.15,0),V(.05,2.4,-.03),.155,.065,0x796248);
    const shades=[0x618541,0x7f9c47,0x859f54,0x517d50,0x739145,0x809d49];
    for(let i=0;i<6;i++){
      const a=i*2.35,r=i===5?.05:.58+.26*rand(),y=2.13+i*.14;
      const end=V(Math.cos(a)*r,y,Math.sin(a)*r);
      tree.branch(V(.02,1.20+.80*rand(),0),end,.085,.041,0x796248);
      canopy(tree,end,.79+.21*rand(),.99,shades[i],rand,false);
    }
    return tree.geometry();
  }
  function meadow() {
    const tree=new TreeMesh(),rand=seed(941);
    for(let i=0;i<9;i++) {
      const a=rand()*TAU,r=rand()*.24,h=.19+rand()*.39;
      const foot=V(Math.cos(a)*r,0,Math.sin(a)*r),side=V(Math.cos(a+1.57)*.038,0,Math.sin(a+1.57)*.038);
      tree.triangle(foot.clone().sub(side),foot.clone().add(side),foot.clone().add(V(Math.cos(a)*.13,h,Math.sin(a)*.13)),
        [0x719444,0x829d4c,0x587c46][i%3]);
    }
    return tree.geometry();
  }
  function lakeside(world,rand,material) {
    // Place stone groups at the actual waterline so their dark feet dip into the lake.
    const coordinates=[];
    for(const [center,radius] of [[-27,3.7],[-19.7,1.9],[-12.4,1.5],[-8.7,.8],
      [1.1,1.8],[4.1,.85],[13.9,1.15],[19.6,2.15],[25.3,2.85]]){
      for(let n=0;n<12;n++){
        const x=center+(rand()-.5)*radius*2;
        let z=0,y=0;
        for(z=1;z<12;z+=.15){
          y=world.groundAt(x,z);
          if(y==null||y<world.waterY+.09)break;
        }
        if(y==null||z>=12)continue;
        z+=(rand()-.5)*.74;
        y=world.groundAt(x,z);
        if(y==null||y<world.waterY-.38||y>world.waterY+.7)continue;
        coordinates.push([x,y-.055,z,.19+rand()*rand()*.58,rand()*TAU]);
      }
    }
    const rocks=new TreeMesh(), rng=seed(501);
    tuft(rocks,V(0,.18,0),.95,.90,0x818c80,rng);
    tuft(rocks,V(.68,.13,.23),.58,.58,0xb7a989,rng);
    const mesh=new T.InstancedMesh(world._geo(rocks.geometry()),material,coordinates.length),pose=new T.Object3D();
    mesh.name='Waterline shingle';mesh.castShadow=mesh.receiveShadow=true;
    coordinates.forEach(([x,y,z,s,angle],i)=>{
      pose.position.set(x,y,z);pose.rotation.set(.18*rand(),angle,.12*rand());
      pose.scale.set(s*(.85+rand()*.84),s,s*(.8+rand()*.4));pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
    });
    world.scene.add(mesh);
  }
  window.plantHarborLandscape = function plantHarborLandscape(world) {
    const rand=seed(942891);
    const floor=(x,z)=>world.groundAt ? world.groundAt(x,z) : world.height(x,z);
    const trees=[[],[],[],[],[]], shrubs=3,grasses=4;
    function plant(kind,x,z,size) {
      let y=floor(x,z);
      if(typeof y!=='number'||!Number.isFinite(y)||y<world.waterY+.08)return;
      trees[kind].push([x,y-.06,z,size,rand()*TAU,.83+rand()*.34]);
    }
    // Interrupted belts leave rock buttresses, the watercourse and the bridge readable.
    for(let i=0;i<480;i++) {
      const x=-50+rand()*100,z=-70+rand()*53;
      if(Math.abs(x+4)<5.2 || (z>-29&&z<-20&&x>-16&&x<10))continue;
      const grove=Math.sin(x*.2+z*.16)+.61*Math.cos(x*.39-z*.15);
      if(grove<.19 || (z>-22&&Math.abs(x)<24))continue;
      const slopeX=Math.abs(floor(x+.9,z)-floor(x-.9,z));
      const slopeZ=Math.abs(floor(x,z+.9)-floor(x,z-.9));
      if(slopeX*slopeX+slopeZ*slopeZ>3.2)continue;
      plant(i%3,x,z,.49+rand()*.86);
    }
    for(const [x,z,s] of [[-24,-3,1.24],[-22,-2.1,.86],[-24.7,-6.2,.94],[-8.9,-8.4,.86],
      [-18,-12.1,1.05],[-22,-11,1.35],[2.1,-12,1.12],[14.5,-10.5,1.16],[24,-4.5,.98],
      [26,-1.15,1.50],[27,-2.8,.92],[25.6,-6.2,1.05],[13.3,-14,.93]])plant(shrubs,x,z,s);
    for(let i=0;i<250;i++){
      const side=i%2?-1:1,x=side*(28+rand()*21),z=-44+rand()*58;
      if(rand()>.57)plant(rand()>.52 ? shrubs : i%3,x,z,.48+rand()*.71);
      plant(grasses,x,z,.80+rand()*1.65);
    }
    for(const [cx,cz] of [[-24,.8],[-20,-1.4],[-8.4,-5.6],[1.75,-10],[13,-12],[23,-1],[25,-7]]){
      for(let i=0;i<16;i++)plant(grasses,cx+(rand()-.5)*2.6,cz+(rand()-.5)*1.6,.45+rand()*.9);
    }
    const geometries=[spruce(0),spruce(1),spruce(2),rowan(),meadow()];
    const material=world._mat(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1}));
    const canopyMaterial=window.finishHarborCanopyMaterial(world._mat(material.clone()));
    if(world.groundAt)lakeside(world,rand,material);
    const pose=new T.Object3D();
    for(let k=0;k<trees.length;k++){
      const entries=trees[k], g=world._geo(geometries[k]);
      if(!entries.length)continue;
      const mesh=new T.InstancedMesh(g,k===shrubs?canopyMaterial:material,entries.length);
      mesh.name=k<3?'Spruce grove':k===shrubs?'Rowan grove':'Meadow grasses';
      mesh.castShadow=k!==grasses;mesh.receiveShadow=true;mesh.frustumCulled=false;
      for(const [i,[x,y,z,s,yaw,width]] of entries.entries()){
        pose.position.set(x,y,z);pose.rotation.set(0,yaw,0);pose.scale.set(s*width,s,s*width);
        pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
      }
      mesh.instanceMatrix.needsUpdate=true;world.scene.add(mesh);
    }
  };
})();
