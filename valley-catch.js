/* A hooked fish breaks the surface at the real float and arcs toward the jetty. */
window.ValleyCatchEffect = class ValleyCatchEffect {
  constructor(valley) {
    this.valley = valley;
    const T = THREE;
    this.group = new T.Group(); this.group.visible = false;
    valley.scene.add(this.group);
    this.bodyMaterial = new T.MeshStandardMaterial({color:0x678178,roughness:.48});
    this.finMaterial = new T.MeshStandardMaterial({color:0x344e51,roughness:.68,side:T.DoubleSide});
    this.silver = new T.MeshStandardMaterial({color:0xe6d8ac,roughness:.52});
    this.dark = new T.MeshStandardMaterial({color:0x182c31,roughness:.38});
    const sphere = new T.SphereGeometry(1,18,12);
    this.geometries = [sphere];
    const oval = (parent,pos,size,material)=>{
      const part = new T.Mesh(sphere,material);part.position.set(...pos);part.scale.set(...size);parent.add(part);
      return part;
    };
    oval(this.group,[0,0,0],[.65,.19,.13],this.bodyMaterial);
    oval(this.group,[.045,-.078,0],[.52,.105,.115],this.silver);
    for(const side of [-1,1]){
      oval(this.group,[.43,.06,.085*side],[.035,.038,.022],this.dark);
      for(let i=0;i<8;i++){
        const x=-.35+i*.078,y=.07+Math.sin(i*2)*.035;
        const z=.13*Math.sqrt(Math.max(.04,1-(x/.65)**2-(y/.19)**2));
        oval(this.group,[x,y,z*side],[.018,.017,.008],this.dark);
      }
    }
    const fin=(parent,vertices,indices)=>{
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
      this.geometries.push(geo);parent.add(new T.Mesh(geo,this.finMaterial));
    };
    this.tail = new T.Group(); this.tail.position.x=-.53; this.group.add(this.tail);
    fin(this.tail,[0,.06,0,-.32,.24,0,-.20,.015,.015,-.32,-.19,0,0,-.055,0],[0,1,2,0,2,4,2,3,4]);
    fin(this.group,[-.2,.14,0,-.21,.30,0,.075,.17,0],[0,1,2]);
    this.from=new T.Vector3();this.to=new T.Vector3();this.hook=new T.Vector3(.62,.015,0);
    this.hookOffset=new T.Vector3();this.trajectory=new T.Vector3();
  }
  play(id){
    const v=this.valley;
    if(v.reduced.matches){this.group.visible=false;return;}
    this.bodyMaterial.color.setHex(({'silver-dace':0x8dacae,'green-carp':0x788356,'creek-trout':0x978269})[id] || 0x8dacae);
    // A UI snapshot may already be idle when the caught event arrives. Preserve
    // the actual last wet point instead of reading a float returned to the rod.
    this.from.copy(v.fishing?.lastWaterPosition||v.bobber.position);this.from.y=v.waterY+.07;
    this.to.copy(v.harborMotion.catchTarget||v.anchors.dock);this.to.y+=.48;
    if(!v.harborMotion.catchTarget){this.to.x=6.05;this.to.z=10.4;}
    this.age=0;this.group.position.copy(this.from);this.group.visible=true;
    this.group.rotation.order='YXZ';this.group.rotation.y=Math.atan2(this.from.z-this.to.z,this.to.x-this.from.x);
    this.group.scale.setScalar(.85);this._placeHook(this.from);
    if(v.fishing)v.fishing.splashAge=0;
    v.reflectionDirty=true;v._queue();
  }
  getHookPosition(target){this.group.updateMatrixWorld(true);return target.copy(this.hook).applyMatrix4(this.group.matrixWorld);}
  _placeHook(point){
    this.hookOffset.copy(this.hook).multiply(this.group.scale).applyQuaternion(this.group.quaternion);
    this.group.position.copy(point).sub(this.hookOffset);this.group.updateMatrixWorld(true);
  }
  update(dt) {
    if(!this.group.visible)return;
    this.age+=dt;
    const t=Math.min(1,this.age/1.12);
    this.trajectory.lerpVectors(this.from,this.to,t);
    this.trajectory.y+=1.85*4*t*(1-t);
    this.group.rotation.z=Math.atan2(1.85*4*(1-2*t),this.from.distanceTo(this.to));
    this.group.rotation.x=Math.sin(t*12)*.28;this.tail.rotation.y=Math.sin(t*32)*.43;
    this.group.scale.setScalar(.85*Math.min(1,(1-t)/.14));
    this._placeHook(this.trajectory);
    if(t>=1 || this.valley.reduced.matches)this.group.visible=false;
  }
  dispose(){this.valley.scene.remove(this.group);this.geometries.forEach(g=>g.dispose());
    for(const m of [this.bodyMaterial,this.finMaterial,this.silver,this.dark])m.dispose();}
};
