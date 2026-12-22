/* Brown trout and silver dace, seen through the harbor surface. */
(() => {
  'use strict';
  const T=window.THREE, tau=Math.PI*2;
  function troutBody() {
    const positions=[],colors=[],indices=[];
    const color=new T.Color();
    function vertex(x,y,z,tone){
      positions.push(x,y,z); color.set(tone).convertSRGBToLinear();colors.push(color.r,color.g,color.b);
      return positions.length/3-1;
    }
    // Paired rings define the head, the full shoulder and a narrow tail wrist.
    const rings=[[-.60,.027,.045],[-.44,.04,.055],[-.19,.09,.125],[.12,.115,.16],[.34,.089,.112],[.49,.049,.063],[.555,.012,.02]];
    const sides=16;
    for(let k=0;k<rings.length;k++){
      const [z,rx,ry]=rings[k];
      for(let j=0;j<sides;j++){
        const a=tau*j/sides,h=Math.sin(a);
        const tone=h>.7?'#525b47':h>.15?((k+j)%4===0?'#58604d':'#89916b'):h>-.45?'#b7b392':'#dbd9c4';
        vertex(Math.cos(a)*rx,h*ry,z,tone);
        if(k){const l=(j+1)%sides,b=(k-1)*sides;indices.push(b+j,b+l,b+sides+j,b+l,b+sides+l,b+sides+j);}
      }
    }
    function fin(points,tone){const ids=points.map(([x,y,z])=>vertex(x,y,z,tone));for(let j=1;j<ids.length-1;j++)indices.push(ids[0],ids[j],ids[j+1]);}
    fin([[0,.035,-.52],[0,.17,-.78],[0,.015,-.71],[0,-.16,-.76],[0,-.035,-.52]],'#79795c');
    fin([[0,.106,-.21],[0,.234,-.16],[0,.19,.012],[0,.144,.06]],'#76765c');
    for(const side of [-1,1]){
      fin([[side*.078,-.032,.23],[side*.205,-.119,.047],[side*.135,-.103,-.005],[side*.079,-.074,.11]],'#bdac8e');
      fin([[side*.054,-.09,-.17],[side*.099,-.143,-.27],[side*.032,-.115,-.24]],'#a39876');
      // The iris is inlaid into the left and right cheek.
      fin([[side*.072,.036,.404],[side*.064,.056,.417],[side*.06,.043,.436],[side*.068,.025,.421]],'#30352c');
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
  }
  window.HarborFish=class HarborFish{
    constructor(world){
      this.world=world;this.pose=new T.Object3D();
      this.time={value:0};this.night={value:0};
      const mat=world._mat(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.58,metalness:.10,transparent:true,depthWrite:false}));
      mat.name='River trout · submerged silver and dace';
      mat.onBeforeCompile=shader=>{
        shader.uniforms.shoalTime=this.time;shader.uniforms.shoalNight=this.night;
        shader.vertexShader='uniform float shoalTime;varying float fishClarity;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          float wag=sin(shoalTime*5.5+instanceMatrix[3].x*1.2+position.z*4.);
          transformed.x+=wag*.145*pow(max(0.,.31-position.z),2.);
        `).replace('#include <project_vertex>',`#include <project_vertex>
          vec3 actualWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
          vec3 lineOfSight=cameraPosition-actualWorld;
          float depth=max(0.,.32-actualWorld.y);
          // Same sightline, depth-tested at the water surface; banks and hulls occlude naturally.
          vec3 surface=actualWorld+lineOfSight*clamp((depth+.012)/max(.02,lineOfSight.y),0.,1.);
          vec4 waterClip=projectionMatrix*viewMatrix*vec4(surface,1.);
          gl_Position.z=waterClip.z/waterClip.w*gl_Position.w;
          fishClarity=clamp(.25+normalize(lineOfSight).y*.94-depth*.21,.12,.78);
        `);
        shader.fragmentShader='uniform float shoalNight;varying float fishClarity;\n'+shader.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );',`
          outgoingLight=mix(outgoingLight,vec3(.032,.115,.111)*(1.-.78*shoalNight),.25);
          diffuseColor.a=fishClarity*(1.-.38*shoalNight);
          gl_FragColor=vec4(outgoingLight,diffuseColor.a);`);
      };
      this.paths=[[-2.5,13.4,3.8,2.0,7,.16],[11.7,15.5,3.1,1.75,6,-.19],[4.3,22.2,4.2,2.1,5,.14]];
      this.members=[];this.paths.forEach((p,s)=>{
        for(let i=0;i<p[4];i++)this.members.push({s,lag:i*.23+(i%2)*.11,across:Math.sin(i*2.46)*.8,
          depth:.21+.30*(.5+.5*Math.sin(i*7.9+s*2)),size:(s===2?.44:.62)+.23*(.5+.5*Math.cos(i*3.7+s))});
      });
      this.school=new T.InstancedMesh(world._geo(troutBody()),mat,this.members.length);
      this.school.name='Lake shoals · trout and silver dace';this.school.layers.set(1);world.camera.layers.enable(1);
      this.school.instanceMatrix.setUsage(T.DynamicDrawUsage);this.school.frustumCulled=false;world.scene.add(this.school);this.update(0);
    }
    update(t){
      this.time.value=t;this.night.value=this.world.weather?._state?.night??0;
      const boat=this.world.skiff?.root.position, p=this.pose;
      this.members.forEach((m,i)=>{
        const [cx,cz,rx,rz,,speed]=this.paths[m.s],a=t*speed+m.s*1.9-m.lag;
        let x=cx+(rx+m.across)*Math.cos(a),z=cz+(rz+m.across*.65)*Math.sin(a);
        if(boat){const dx=x-boat.x,dz=z-boat.z,d=Math.hypot(dx,dz);if(d<2.8&&d>.02){const avoid=(2.8-d)*.66/d;x+=dx*avoid;z+=dz*avoid;}}
        p.position.set(x,this.world.waterY-m.depth+Math.sin(t*.81+i)*.032,z);
        p.rotation.set(.025*Math.sin(t+i),Math.atan2(-rx*Math.sin(a)*speed,rz*Math.cos(a)*speed),.045*Math.sin(t*1.1+i));
        p.scale.setScalar(m.size);p.updateMatrix();this.school.setMatrixAt(i,p.matrix);
      });
      this.school.instanceMatrix.needsUpdate=true;
    }
  };
})();
