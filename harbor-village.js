/* A built, inhabited harbour. All geometry is original; no imported models.
   Build after terrain and before ValleyScene's static material batching. */
(() => {
  'use strict';
  window.buildHarborVillage = function buildHarborVillage(w) {
    if (w.harborVillage) return w.harborVillage;
    const T = window.THREE, V = (x, y, z) => new T.Vector3(x, y, z);
    const village = new T.Group(); village.name = 'Harbour / village'; w.scene.add(village); w.harborVillage = village;
    const motion = w.harborMotion = w.harborMotion || {};
    let seed = 81422;
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
    const mat = (color, options = {}) => w._mat(new T.MeshStandardMaterial({ color, roughness: .84, ...options }));
    const m = {
      timber: mat('#665547'), wood: mat('#92775b'), worn: mat('#9e866b'), darkWood: mat('#71604d'),
      stone: mat('#9c9d86'), darkStone: mat('#777d70'), path: mat('#bdb69a'), mortar: mat('#848a7e'),
      wall: [mat('#d6b98b'), mat('#bf7156'), mat('#9ea991'), mat('#d3a258'), mat('#73988d')],
      redRoof: [mat('#95654d'), mat('#ad7157')],
      goldRoof: [mat('#9f8055'), mat('#b5935e')],
      blueRoof: [mat('#566d74'), mat('#728589')],
      white: mat('#e2d5b2'), red: mat('#ae4837'), teal: mat('#4c8178'), metal: mat('#46565a', { metalness: .55, roughness: .42 }),
      glass: mat('#4a6565', { metalness: .18, roughness: .28 }),
      lit: mat('#80684a', { metalness: .08, roughness: .29 }),
      pane: mat('#49605e', { metalness: .12, roughness: .24 }),
      lamp: mat('#f0c77f', { emissive: new T.Color('#efb956').convertSRGBToLinear(), emissiveIntensity: .6 }),
      cloth: mat('#ddd0a5', { side: T.DoubleSide }), rope: mat('#a18b60'),
      soil: mat('#6b4d35'), leaf: mat('#5b803e', { side: T.DoubleSide }), leafLight: mat('#8c9d43', { side: T.DoubleSide }),
      flower: mat('#bb6682'), flowerLight: mat('#d8bd87'), skin: mat('#c78e65'),
      blueCoat: mat('#3d6675'), creamShirt: mat('#d4c8a3'), trousers: mat('#4d5553'), boots: mat('#4b3d31'), fruit: mat('#efdfb6')
    };
    // Advance the original layout seed without allocating a grain map.
    for (let i=0;i<16384;i++) random();
    const pigments=window.HarborPigments;
    function finish(material,kind){
      material.userData.harborSurface=kind;
      material.roughness=.96;
      material.metalness=0;
      return material;
    }
    for(const k of ['timber','wood','darkWood','worn','teal'])finish(m[k],'wood');
    for(const panel of m.wall)finish(panel,'lime');
    for(const stone of [m.stone,m.darkStone,m.mortar,m.path])finish(stone,'stone');
    m.greenCloth=finish(mat('#5c8580'),'cloth');
    m.endWood=finish(mat('#b89a72'),'wood');
    m.gable=pigments.gable(mat('#a08366'));
    m.sail=pigments.sail(mat('#eddbb5',{side:T.DoubleSide}));
    for(const [name,entry] of Object.entries(m)){
      if(Array.isArray(entry))entry.forEach((material,i)=>{material.name=name+' '+(i+1);});
      else entry.name=name;
    }
    m.metal.metalness=.04;m.metal.roughness=.87;
    for(const panel of [m.glass,m.lit,m.pane]){panel.metalness=0;panel.roughness=.92;}
    const dockMaterials=['#a48e73','#a99376','#a28c72','#a89177'].map(c=>finish(mat(c),'wood'));
    for(const set of [m.redRoof,m.goldRoof,m.blueRoof]){
      set[0].userData.harborSeasonSurface='roof';
      pigments.slate(set[1]);
    }
    w.harborWetness={value:0};
    w.quayLightReady=Promise.resolve(true);
    w.harborMaterialsReady=Promise.resolve([]);
    const windowGlow = w.scene.userData.harborWindowGlow ??= { value: .05 };
    // The glass, the cast light on the timber and the water share the same
    // anchors. A single uniform dims the lamps in rain or bright daylight.
    const pierLights=w.pierLights=[new T.Vector2(5.3,12),new T.Vector2(8.7,8),new T.Vector2(5.3,4)];
    m.lamp.onBeforeCompile=shader=>{
      shader.uniforms.roomGlow=windowGlow;
      shader.fragmentShader='uniform float roomGlow;\n'+shader.fragmentShader
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=.22+2.48*roomGlow;');
    };
    m.lamp.customProgramCacheKey=()=>'harbor-oil-lamps-28';
    // The original pane UV retains its fine sash and folded curtain after geometry merging.
    for (const [pane, occupied] of [[m.pane, false], [m.lit, true]]) {
      pane.onBeforeCompile = shader => {
        shader.uniforms.roomGlow = windowGlow;
        shader.vertexShader = 'varying vec2 roomUv;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nroomUv=uv;');
        shader.fragmentShader = 'uniform float roomGlow; varying vec2 roomUv;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          ${pigments.paneInk}
          vec2 back=roomUv;
          vec2 pixel=max(fwidth(back),vec2(.001));
          float edge=min(min(back.x,1.-back.x),min(back.y,1.-back.y));
          float inset=smoothstep(.025,.065+max(pixel.x,pixel.y),edge);
          float cloth=1.-smoothstep(.14,.22+pixel.x,back.x+.09*back.y);
          float paper=smoothstep(.47,.53+pixel.x,back.x+.16*back.y);
          float skyBand=smoothstep(.65-pixel.y,.69+pixel.y,back.y-.23*back.x);
          diffuseColor.rgb*=mix(.58,1.,inset)*(1.-cloth*.24);
          totalEmissiveRadiance+=vec3(.042,.093,.105)*skyBand*inset*(1.-sashInk)*max(0.,1.-roomGlow);
          vec2 flame=(back-vec2(.63,.36))*vec2(3.3,2.8);
          float shine=1./(1.+dot(flame,flame));
          totalEmissiveRadiance+=${occupied ? 'mix(vec3(.84,.25,.053),vec3(1.,.57,.19),paper)*(.018+roomGlow*(.85+shine*1.04))' : 'vec3(.09,.16,.19)*.12'}*mix(.27,1.,inset)*(1.-cloth*.46)*(1.-sashInk*.81);
        `);
      };
      pane.customProgramCacheKey = () => 'gouache-room-v26-' + occupied;
    }
    for(const material of [...dockMaterials,m.path]){
      material.onBeforeCompile=shader=>{
        shader.uniforms.harborWetness=w.harborWetness;
        shader.fragmentShader='uniform float harborWetness;\n'+shader.fragmentShader
          .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(1.),vec3(.72,.79,.85),harborWetness);');
        if(material===m.path)return;
        shader.uniforms.roomGlow=windowGlow;
        shader.uniforms.pierLights={value:pierLights};
        shader.vertexShader='varying vec2 pier;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\npier=(modelMatrix*vec4(transformed,1.)).xz;');
        shader.fragmentShader='varying vec2 pier;uniform float roomGlow;uniform vec2 pierLights[3];\n'+shader.fragmentShader
          .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
            float reach=0.;
            for(int i=0;i<3;i++){
              vec2 delta=pier-pierLights[i];
              float spill=max(0.,1.-dot(delta,delta)*.23);
              reach+=spill*spill;
            }
            totalEmissiveRadiance+=roomGlow*reach*vec3(.30,.113,.022)*(1.+harborWetness*.28);`);
      };
      material.customProgramCacheKey=()=>material===m.path?'rain-on-painted-quay-27':'lamp-on-pier-28';
    }
    function facadeMaterial(base, parent, width, depth, height, porch, warmUpper) {
      const material = mat('#ffffff'); material.copy(base); material.name = 'Harbor / painted lime and eaves';
      parent.updateWorldMatrix(true, false);
      const inverse = parent.matrixWorld.clone().invert();
      material.onBeforeCompile = shader => {
        shader.uniforms.hFacadeInverse = { value: inverse };
        shader.uniforms.hFacade = { value: new T.Vector4(width, height, depth, porch) };
        shader.uniforms.hWarmUpper = { value: warmUpper };
        shader.uniforms.roomGlow = windowGlow;
        shader.vertexShader = 'uniform mat4 hFacadeInverse; varying vec3 hLocal;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nhLocal=(hFacadeInverse*modelMatrix*vec4(transformed,1.)).xyz;');
        shader.fragmentShader = `uniform vec4 hFacade; uniform float roomGlow,hWarmUpper; varying vec3 hLocal;
          float warmReveal(vec2 point,vec2 halfSize) {
            vec2 d=max(abs(point)-halfSize,vec2(0.));
            float sill=smoothstep(.02,.85,-point.y);
            float nearField=exp(-length(d*vec2(2.75,3.3)));
            float scattered=exp(-dot(d*vec2(1.04,1.34),d*vec2(1.04,1.34)));
            return nearField*.54+scattered*(.25+.12*sill);
          }
        ` + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float wearWidth=max(fwidth(hLocal.y),.012);
          float shadowLine=hFacade.y-.28+.065*clamp(hLocal.x,-2.,2.);
          float shadow=smoothstep(shadowLine-wearWidth,shadowLine+wearWidth,hLocal.y);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.61,.69,.78),shadow);
          float footing=1.-smoothstep(.47-wearWidth,.51+wearWidth,hLocal.y);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.83,.87,.86),footing);
        `);
        shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          if(hLocal.z>hFacade.z*.5-hFacade.w-.025){
            float bounce=warmReveal(hLocal.xy-vec2(-hFacade.x*.23,1.58),vec2(.31));
            if(hWarmUpper!=0.)bounce+=warmReveal(hLocal.xy-vec2(hWarmUpper*hFacade.x*.24,hFacade.y*.76),vec2(.36,.47));
            if(hFacade.w==0.)bounce+=warmReveal(hLocal.xy-vec2(hFacade.x*.24,1.38),vec2(.335,.46));
            totalEmissiveRadiance+=sqrt(max(diffuseColor.rgb,vec3(0.)))*vec3(.86,.34,.075)*roomGlow*bounce;
          }else if(hLocal.x>hFacade.x*.5-.025){
            float sideBounce=warmReveal(vec2(hLocal.z+.15,hLocal.y-1.45),vec2(.36,.455));
            totalEmissiveRadiance+=sqrt(max(diffuseColor.rgb,vec3(0.)))*vec3(.86,.34,.075)*roomGlow*sideBounce;
          }`);
      };
      material.customProgramCacheKey = () => 'painted-eaves-v26';
      return material;
    }
    const box = w.box || w._geo(new T.BoxGeometry(1, 1, 1));
    const cylinder = w._geo(new T.CylinderGeometry(.5, .5, 1, 16));
    const sphere = w._geo(new T.SphereGeometry(1, 12, 8));
    const stone = w._geo(new T.IcosahedronGeometry(1, 0));
    const circle = w._geo(new T.CylinderGeometry(.5, .5, 1, 32));
    // A plane cut leaves slim light-catching arrises on the largest timbers.
    // All rafters and sills share the same little section, including its end grain orientation.
    function hewnMember(axis) {
      const profile=[[-.50,-.40],[-.43,-.50],[.42,-.50],[.50,-.39],[.50,.43],[.40,.50],[-.40,.50],[-.50,.42]];
      const p=[],uv=[];
      const vertex=(end,i,u,v)=>{
        const [a,b]=profile[i];
        if(axis===0)p.push(end,a,b);else if(axis===1)p.push(b,end,a);else p.push(a,b,end);
        uv.push(u,v);
      };
      for(let i=0;i<profile.length;i++){
        const j=(i+1)%profile.length;
        for(const [e,k] of [[-.5,i],[-.5,j],[.5,j],[-.5,i],[.5,j],[.5,i]])
          vertex(e,k,e+.5,(k===i?i:i+1)/2);
      }
      for(let i=1;i<profile.length-1;i++)for(const end of [-.5,.5]){
        for(const k of end>0?[0,i,i+1]:[0,i+1,i])vertex(end,k,profile[k][0]+.5,profile[k][1]+.5);
      }
      const g=w._geo(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g;
    }
    const hewnTimbers=[0,1,2].map(hewnMember);
    function mesh(geo, material, xyz, parent = village, shadow = true) {
      const o = new T.Mesh(geo, material); o.position.set(...xyz); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o;
    }
    function block(size, xyz, material, parent = village, yaw = 0) {
      const axis = size[1] > size[0] && size[1] > size[2] ? 1 : size[2] > size[0] ? 2 : 0;
      const kind = material.userData.harborSurface;
      const timber = size[axis]>.65 && Math.min(...size)>=.085 && size[(axis+1)%3]<.50 && size[(axis+2)%3]<.50;
      const geo = kind === 'wood' && timber ? hewnTimbers[axis] : box;
      const o = mesh(geo, material, xyz, parent); o.scale.set(...size); o.rotation.y = yaw; return o;
    }
    function beam(a, b, radius, material, parent = village, square = true) {
      const av = V(...a), bv = V(...b), delta = bv.clone().sub(av);
      const o = mesh(square ? (material.userData.harborSurface==='wood' && radius>=.10 ? hewnTimbers[1] : box) : cylinder, material, av.add(bv).multiplyScalar(.5).toArray(), parent);
      o.scale.set(radius, delta.length(), radius); o.quaternion.setFromUnitVectors(V(0, 1, 0), delta.normalize()); return o;
    }
    function ball(xyz, scale, material, parent = village) { const o = mesh(sphere, material, xyz, parent); o.scale.set(...scale); return o; }
    function mergeLocal(root) {
      root.updateWorldMatrix(true, true);
      const inverse = root.matrixWorld.clone().invert(), batches = new Map();
      root.traverse(o => { if (o.isMesh) { if (!batches.has(o.material)) batches.set(o.material, []); batches.get(o.material).push(o); } });
      for (const [material, pieces] of batches) {
        const positions = [], normals = [], uv = [];
        for (const part of pieces) {
          const geom = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone(); geom.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, part.matrixWorld));
          positions.push(...geom.attributes.position.array); normals.push(...geom.attributes.normal.array); uv.push(...(geom.attributes.uv?.array || new Float32Array(geom.attributes.position.count * 2))); geom.dispose(); part.parent.remove(part);
        }
        const combined = w._geo(new T.BufferGeometry()); combined.setAttribute('position', new T.Float32BufferAttribute(positions, 3)); combined.setAttribute('normal', new T.Float32BufferAttribute(normals, 3)); combined.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); mesh(combined, material, [0, 0, 0], root);
      }
    }
    function pick(o, id) { if (w._pick) w._pick(o, id); else { o.userData.valleyId = id; w.pickables.push(o); } return o; }
    function label(text, width, xyz, parent = village) {
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
      const c = canvas.getContext('2d'); c.fillStyle = '#3e493e'; c.fillRect(0, 0, 512, 96);
      c.strokeStyle = '#b4a174'; c.lineWidth = 3; c.strokeRect(7, 7, 498, 82);
      c.fillStyle = '#e7d5a7'; c.font = 'bold 40px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 256, 51);
      const tex = w._tex(new T.CanvasTexture(canvas)); tex.encoding = T.sRGBEncoding;
      return mesh(w._geo(new T.PlaneGeometry(width, width * 96 / 512)), mat('#ffffff', { map: tex }), xyz, parent);
    }
    // Geraniums in the existing window boxes. Broad folded leaves and cupped
    // petals keep their separate silhouettes even when the light comes from behind.
    function geraniumPart(isBloom) {
      const p=[];
      const tri=(a,b,c)=>p.push(...a,...b,...c);
      if(isBloom){
        for(let head=0;head<4;head++){
          const cx=.035*Math.cos(head*2.4),cy=.19+.027*Math.sin(head*1.37),cz=.028*Math.sin(head*2.4);
          for(let i=0;i<5;i++){
            const a=i*Math.PI*.4+head*.63,dx=Math.cos(a),dy=Math.sin(a);
            const petal=(length,spread,lift)=>[cx+dx*length-dy*spread,cy+dy*length+dx*spread,cz+lift];
            const root=petal(0,0,0),left=petal(.017,.012,.008),right=petal(.017,-.012,.008),tip=petal(.026,0,.014);
            tri(root,right,tip);tri(root,tip,left);
          }
        }
      }else{
        for(let i=0;i<7;i++){
          const a=i*2.4,dx=Math.cos(a),dz=Math.sin(a),size=.88+.15*Math.cos(i*1.5);
          const leaf=(length,spread,h)=>[(dx*length-dz*spread)*size,h*size,(dz*length+dx*spread)*size];
          const crease=leaf(.054,0,.123),root=leaf(0,0,.048);
          const edge=[root,leaf(.044,-.032,.110),leaf(.065,-.047,.12),leaf(.078,-.044,.117),
            leaf(.102,-.025,.12),leaf(.113,0,.109),leaf(.099,.024,.119),leaf(.072,.042,.116),leaf(.039,.035,.108),root];
          for(let j=1;j<edge.length;j++)tri(crease,edge[j-1],edge[j]);
        }
        tri([-.005,.03,0],[.006,.031,0],[.003,.206,0]);
      }
      const g=w._geo(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(p.length/3*2),2));
      g.computeVertexNormals();
      if(!isBloom){
        const n=g.attributes.normal,pt=g.attributes.position;
        const center=V(0,.058,0),radial=V(0,0,0);
        for(let i=0;i<n.count;i++){
          radial.fromBufferAttribute(pt,i).sub(center).normalize();
          n.setXYZ(i,radial.x,radial.y,radial.z);
        }
      }
      return g;
    }
    const boxLeaves=geraniumPart(false),boxBlossoms=geraniumPart(true);
    m.flower.side=T.DoubleSide;
    function flowerBox(parent, x, y, z, width) {
      block([width, .18, .25], [x, y, z], m.worn, parent);
      block([width - .08, .035, .19], [x, y + .105, z], m.soil, parent);
      for (let i = 0; i < 6; i++) {
        const px=x-width*.4+i*width*.16,az=i*2.4+x,scale=.96+.17*Math.sin(az*1.34);
        const base=[px,y+.105,z+.027*Math.cos(az)];
        const leaves=mesh(boxLeaves,i%3 ? m.leaf : m.leafLight,base,parent);leaves.rotation.y=az;leaves.scale.setScalar(scale);
        if(i%2){
          const blossom=mesh(boxBlossoms,m.flower,base,parent);
          blossom.rotation.y=.43*Math.sin(az);blossom.scale.setScalar(scale);
        }
      }
    }
    function windowFrame(parent, x, y, z, width = .72, height = .98, glow = false, flowers = false) {
      // The glazing sits back from a built jamb so the reveal casts a real shadow.
      block([width, height, .025], [x, y, z + .025], glow ? m.lit : m.pane, parent);
      for(const side of [-1,1])
        block([.075,height+.14,.15],[x+side*(width+.075)*.5,y,z+.073],m.timber,parent);
      for(const side of [-1,1])
        block([width,.072,.15],[x,y+side*(height+.072)*.5,z+.073],m.darkWood,parent);
      block([width + .24, .09, .24], [x, y - height / 2 - .08, z + .04], m.worn, parent);
      for (const side of [-1, 1]) {
        block([.18, height + .14, .075], [x + side * (width / 2 + .17), y, z + .035], m.teal, parent);
      }
      if (flowers) flowerBox(parent, x, y - height / 2 - .03, z + .15, width + .1);
    }
    function rail(parent, x0, x1, y, z, material = m.timber) {
      beam([x0, y + .72, z], [x1, y + .72, z], .065, material, parent);
      beam([x0, y + .19, z], [x1, y + .19, z], .045, material, parent);
      for (let x = x0; x <= x1 + .01; x += .48) block([.076, .70, .076], [x, y + .36, z], material, parent);
    }
    function roof(parent, width, depth, y, rise, colors) {
      const hw=width*.5+.28, dz=depth+.64, slope=Math.hypot(hw,rise),angle=Math.atan2(rise,hw);
      const rows=7,columns=Math.ceil(dz/.42);
      for(const side of [-1,1]){
        const panel=w._geo(pigments.roofGeometry(box.clone(),slope,dz,side));
        const shell=mesh(panel,colors[1],[side*hw*.5,y+rise*.5+.07,0],parent);
        shell.scale.set(slope+.035,.15,dz);shell.rotation.z=-side*angle;
        // Subsequent buildings, occupants and produce share the original layout seed.
        for(let i=0;i<rows*columns;i++)random();
        for (const z of [-dz / 2, dz / 2]) beam([0, y + rise + .04, z], [side * hw, y + .04, z], .12, m.timber, parent);
        beam([side * hw, y, -dz / 2], [side * hw, y, dz / 2], .12, m.timber, parent);
        for (let rafter = 0; rafter < 4; rafter++) {
          const tail = block([.48, .10, .095], [side * (hw - .16), y + rise * .11 - .095, -dz * .36 + rafter * dz * .24], m.wood, parent);
          tail.rotation.z = -side * angle;
        }
      }
      block([.17, .14, dz + .08], [0, y + rise + .12, 0], colors[0], parent);
      const geo = w._geo(new T.BufferGeometry()); geo.setAttribute('position', new T.Float32BufferAttribute([-width / 2, y, 0, width / 2, y, 0, 0, y + rise, 0], 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2)); geo.computeVertexNormals();
      for(const end of [-1,1]){
        const face=mesh(geo,m.gable,[0,0,end*depth*.5],parent);
        face.receiveShadow=false;
        if(end<0)face.rotation.y=Math.PI;
      }
    }
    function lantern(parent, x, y, z) {
      beam([x, y + .18, z], [x, y + .18, z + .30], .05, m.metal, parent);
      block([.21, .27, .19], [x, y, z + .26], m.lamp, parent);
      for (const offset of [-.17, .17]) block([.28, .05, .25], [x, y + offset, z + .26], m.metal, parent);
      for (const sx of [-.10, .10]) beam([x + sx, y - .15, z + .36], [x + sx, y + .15, z + .36], .027, m.metal, parent);
    }
    function barrel(parent, x, y, z, scale = 1) {
      const body = mesh(w._geo(new T.CylinderGeometry(.32, .29, .72, 12)), m.wood, [x, y + .36 * scale, z], parent); body.scale.setScalar(scale);
      for (const by of [.14, .57]) { const ring = mesh(w._geo(new T.TorusGeometry(.314 * scale, .025 * scale, 4, 16)), m.metal, [x, y + by * scale, z], parent); ring.rotation.x = Math.PI / 2; }
      return body;
    }
    function crate(parent, x, y, z, size = .55) {
      block([size, size, size], [x, y + size / 2, z], m.darkWood, parent);
      for (const sy of [.08, size - .08]) for (const side of [-1, 1]) block([size + .025, .07, .035], [x, y + sy, z + side * size / 2], m.worn, parent);
      for (const side of [-1, 1]) beam([x - size / 2, y + .08, z + side * (size / 2 + .025)], [x + size / 2, y + size - .08, z + side * (size / 2 + .025)], .055, m.worn, parent);
    }
    function building({ x, z, width, depth, height, wall, color, yaw = 0, balcony = false, colonnade = false, post = false, stilt = false, sign = '' }) {
      const g = new T.Group(); g.name = sign || 'Harbour house'; g.position.set(x, 2 + (random() - .5) * .22, z); g.rotation.y = yaw; village.add(g);
      g.userData.footprint = { width, depth, height, yaw };
      const plinth = .48, front = depth / 2;
      if (stilt) {
        block([width + .38, .20, depth + .55], [0, .10, .12], m.darkWood, g);
        for (const px of [-width / 2 + .12, width / 2 - .12]) for (const pz of [-depth / 2 + .12, depth / 2 + .16]) {
          const pile = mesh(cylinder, m.timber, [px, -1.0, pz], g); pile.scale.set(.30, 2.6, .30);
          beam([px, -1.0, pz], [-px, .03, pz], .13, m.darkWood, g);
        }
        for (const px of [-width / 2 + .15, width / 2 - .15]) beam([px, -.6, -depth / 2], [px, .04, depth / 2], .13, m.timber, g);
      } else block([width + .12, .68, depth + .15], [0, -.01, 0], m.mortar, g);
      if (!stilt) for (let row = 0; row < 2; row++) {
        // Staggered, recessed mortar joints continue around the visible returns.
        for (let start = -width / 2 - (row % 2) * .25; start < width / 2; start += .52) {
          const left = Math.max(start, -width / 2), right = Math.min(start + .49, width / 2);
          if (right-left>.045) block([right-left, .23, .15], [(left+right)/2, -.2+row*.26, front+.05], row ? m.stone : m.darkStone, g);
        }
        for (const side of [-1, 1]) for (let start = -depth / 2 - (row % 2) * .26; start < depth / 2; start += .54) {
          const near = Math.max(start, -depth/2), far = Math.min(start+.51, depth/2);
          if(far-near>.045) block([.15,.23,far-near],[side*(width/2+.045),-.2+row*.26,(near+far)/2],row?m.stone:m.darkStone,g);
        }
      }
      const porch = colonnade ? .95 : 0;
      const warmUpper = post || x < -18 ? -1 : balcony && !stilt ? 1 : 0;
      const exposedWall = facadeMaterial(wall, g, width, depth, height, porch, warmUpper);
      const body = block([width, height - plinth, depth - porch], [0, (height + plinth) / 2, -porch / 2], exposedWall, g);
      if (post) pick(body, 'post');
      for (const side of [-1, 1]) for (const px of [-width / 2 + .06, width / 2 - .06]) block([.13, height - plinth + .16, .14], [px, (height + plinth) / 2, side * (front - porch * (side > 0 ? 1 : 0))], m.timber, g);
      for (const by of [plinth + .12, height * .54, height - .06]) block([width + .13, .12, .16], [0, by, front - porch + .05], m.timber, g);
      const frontZ = front - porch + .08;
      for (const wx of [-width * .24, width * .24]) windowFrame(g, wx, height * .76, frontZ, .72, .94, Math.sign(wx)===warmUpper, true);
      if (height > 6) for (const wx of [-width * .24, width * .24]) windowFrame(g, wx, 3.1, frontZ, .67, .83, false, false);
      if (!colonnade) windowFrame(g, width * .24, 1.38, frontZ, .67, .92, true, false);
      const doorX = -width * .23;
      const door = block([.86, 1.83, .10], [doorX, 1.13, frontZ + .02], m.timber, g); if (post) pick(door, 'post');
      block([.63, .63, .04], [doorX, 1.58, frontZ + .085], m.lit, g);
      block([.045, .63, .045], [doorX, 1.58, frontZ + .12], m.white, g);
      block([.09, .055, .045], [doorX + .27, .99, frontZ + .10], m.worn, g);
      block([1.12, .16, .48], [doorX, .28, frontZ + .16], m.stone, g);
      // Visible side windows break the mass into real rooms at both levels.
      for (const side of [-1, 1]) {
        const wallSide = new T.Group(); wallSide.position.set(side * (width / 2 + .02), 0, -.15); wallSide.rotation.y = side * Math.PI / 2; g.add(wallSide);
        for (const wy of [1.45, height * .76]) windowFrame(wallSide, 0, wy, 0, .72, .91, side > 0 && wy < 2, false);
      }
      if (balcony || colonnade) {
        const level = height * .54 + .04, balconyFront = front + (colonnade ? .48 : .67);
        block([width + .34, .14, 1.18], [0, level, balconyFront - .48], m.wood, g);
        rail(g, -width / 2 - .12, width / 2 + .12, level, balconyFront);
        for (const side of [-1, 1]) beam([side * width * .38, level - .75, front - .03], [side * width * .38, level, balconyFront - .10], .13, m.timber, g);
        if (colonnade) {
          for (const px of [-width / 2 + .1, -width / 6, width / 6, width / 2 - .1]) {
            block([.17, level, .17], [px, level / 2, balconyFront - .07], m.timber, g);
            block([.29, .16, .29], [px, .13, balconyFront - .07], m.stone, g);
            for (const side of [-1, 1]) beam([px, level - .45, balconyFront - .07], [px + side * .33, level - .05, balconyFront - .07], .08, m.worn, g);
          }
          block([width + .5, .16, 1.5], [0, .08, balconyFront - .60], m.wood, g);
        }
      }
      if (sign) {
        const text = label(sign, Math.min(3.2, width * .82), [0, height * .54 - .42, front + .12], g); if (post) pick(text, 'post');
      }
      lantern(g, doorX + .66, 2.03, frontZ + .06);
      if(colonnade)block([width,.095,porch+.12],[0,height-.043,front-porch*.5],m.darkWood,g);
      roof(g, width, depth, height, width * .32, color);
      // Front-facing knee braces sit behind the verge. A glazed oculus and
      // a red letter box distinguish the post office from the timber houses.
      const rise=width*.32;
      block([width+.07,.105,.15],[0,height+.02,front+.06],m.timber,g);
      if(post){
        const cy=height+rise*.413;
        const trim=mesh(w._geo(new T.TorusGeometry(.34,.062,6,24)),m.endWood,[0,cy,front+.12],g);
        const pane=mesh(w._geo(new T.CircleGeometry(.32,24)),m.lit,[0,cy,front+.08],g);
        pick(trim,'post');pick(pane,'post');
        pick(block([.60,.80,.39],[width*.31,.66,front+.60],m.red,g),'post');
        const boxTop=mesh(w._geo(new T.CylinderGeometry(.211,.211,.63,10,1,false,0,Math.PI)),m.red,[width*.31,1.055,front+.60],g);
        boxTop.rotation.z=Math.PI/2;
        pick(boxTop,'post');
        block([.41,.074,.05],[width*.31,.91,front+.81],m.darkWood,g);
        block([.35,.16,.04],[width*.31,.62,front+.81],m.white,g);
      }else block([.116,rise,.127],[0,height+rise*.50,front+.052],m.timber,g);
      if(post||balcony||colonnade)for(const side of [-1,1]){
        const x=side*width*.205;
        beam([x,height,front+.064],[x,height+rise*.59,front+.064],.087,m.timber,g);
        beam([x,height+rise*.54,front+.067],[side*width*.41,height,front+.067],.077,m.timber,g);
      }
      block([.43, 1.15, .47], [-width * .25, height + width * .20, -depth * .24], m.stone, g);
      block([.57, .12, .61], [-width * .25, height + width * .20 + .63, -depth * .24], m.darkStone, g);
      if (post) { barrel(g, width * .38, .15, front + .25, .8); crate(g, width * .20, .15, front + .40); }
      return g;
    }
    // Two clustered banks frame the incoming water. The opening remains unbuilt.
    const homes = [
      { x: 6.3, z: -4.2, width: 4.2, depth: 3.4, height: 5.8, wall: m.wall[0], color: m.redRoof, colonnade: true, post: true, yaw: -.07, sign: 'HARBOUR POST' },
      { x: 12.5, z: .5, width: 3.55, depth: 3.05, height: 4.1, wall: m.wall[4], color: m.blueRoof, balcony: true, stilt: true, yaw: .08, sign: 'NETS & TACKLE' },
      { x: 2.8, z: -8.3, width: 3.20, depth: 3.5, height: 6.65, wall: m.wall[1], color: m.goldRoof, yaw: -.12 },
      { x: 10.5, z: -9.8, width: 4.8, depth: 3.6, height: 4.2, wall: m.wall[3], color: m.redRoof, balcony: true, yaw: .14 },
      { x: -9.9, z: -7.1, width: 3.2, depth: 3.4, height: 5.8, wall: m.wall[3], color: m.redRoof, balcony: true, yaw: -.12 },
      { x: -17.0, z: -3.2, width: 4.7, depth: 3.7, height: 4.2, wall: m.wall[1], color: m.goldRoof, colonnade: true, yaw: .1, sign: 'THE TIDE HOUSE' },
      { x: -21.0, z: -6.3, width: 3.2, depth: 4.2, height: 6.4, wall: m.wall[2], color: m.redRoof, yaw: -.14 },
      { x: -15.3, z: -9.8, width: 4.0, depth: 3.8, height: 5.0, wall: m.wall[4], color: m.blueRoof, balcony: true, yaw: .18 },
      { x: -10.4, z: -.75, width: 3.0, depth: 4.8, height: 2.7, wall: m.wall[2], color: m.blueRoof, yaw: Math.PI / 2, sign: 'FISH MARKET' }
    ].map(building);
    village.userData.buildings = homes.map(o => ({ x: o.position.x, z: o.position.z, name: o.name, ...o.userData.footprint }));
    w.anchors.post = V(6.3, 3.5, -1.0);

    // Continuous quay, stepped masonry and compact stone alleys tie the houses together.
    for (const [a, b] of [[-22.8, -8.1], [1.1, 19.0]]) {
      for (let x = a; x < b; x += 3.0) block([Math.min(3.0, b - x), .30, 1.48], [x + Math.min(3.0, b - x) / 2, 1.88, .38 + Math.sin(x * .55) * .28], m.stone);
      for (let x = a + .28; x < b; x += .58) {
        const edgeZ = 1.12 + Math.sin(x * .55) * .28;
        block([.54, .28, .38], [x, 1.79, edgeZ], m.darkStone);
        const slab = block([.51 + random() * .05, .055, .74], [x, 2.08, .53 + random() * .08], random() > .6 ? m.path : m.stone); slab.castShadow = false;
        if (random() > .40) { const pebble = mesh(stone, random() > .5 ? m.darkStone : m.stone, [x + (random() - .5) * .2, .65 + random() * .5, edgeZ + .24]); pebble.scale.set(.26 + random() * .2, .22 + random() * .25, .30 + random() * .2); pebble.rotation.set(random(), random() * 3, random()); }
      }
    }
    for (const x of [-18.2, -12.5, 2.1, 5.4, 14.5]) for (let z = -9; z <= 0; z += .6) {
      const p = block([.87, .055, .54], [x + Math.sin(z * .7) * .13, 2.04, z], random() < .4 ? m.stone : m.path); p.castShadow = false;
    }
    // A fabric shop awning, rope bollards and dockside supplies add a human scale.
    for (let i = 0; i < 7; i++) {
      const canopy = block([.43, .045, 1.25], [11.2 + i * .43, 4.08, 2.88], i % 2 ? m.cloth : m.greenCloth); canopy.rotation.x = .18;
      block([.43, .22, .045], [11.2 + i * .43, 3.88, 3.51], i % 2 ? m.cloth : m.greenCloth);
    }
    for (const x of [11.1, 14.0]) beam([x, .3, 3.48], [x, 4.06, 3.48], .09, m.timber);
    for (let i = 0; i < 12; i++) block([3.6, .12, .24], [12.5, 2.05, 2.05 + i * .24], m.worn);
    for (const x of [10.9, 14.1]) for (const z of [2.2, 4.65]) { const p = mesh(cylinder, m.timber, [x, 1.0, z]); p.scale.set(.21, 2.8, .21); }
    for (const [x, z] of [[-9, .4], [2.1, .8], [14.8, .55]]) {
      barrel(village, x, 2.05, z, .8); crate(village, x + .63, 2.05, z + .13, .47);
    }
    // A taller, narrow clock loft gives the roofs a distinct village silhouette.
    const clock = new T.Group(); clock.name = 'Clock loft'; clock.position.set(10.5, 0, -9.5); village.add(clock);
    block([1.65, 3.4, 1.60], [0, 7.95, 0], m.wall[0], clock);
    for (const x of [-.79, .79]) for (const z of [-.77, .77]) block([.11, 3.6, .11], [x, 7.95, z], m.timber, clock);
    block([2.0, .16, 1.98], [0, 9.68, 0], m.timber, clock);
    const clockRoof = mesh(w._geo(new T.ConeGeometry(1.53, 1.40, 4)), m.redRoof[0], [0, 10.46, 0], clock); clockRoof.rotation.y = Math.PI / 4;
    beam([0, 11.13, 0], [0, 11.49, 0], .055, m.metal, clock);
    const face = mesh(w._geo(new T.CircleGeometry(.48, 40)), m.white, [0, 8.85, .815], clock);
    const rim = mesh(w._geo(new T.TorusGeometry(.49, .035, 5, 40)), m.timber, [0, 8.85, .83], clock);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, tick = block([.025, i % 3 ? .055 : .09, .015], [Math.sin(a) * .38, 8.85 + Math.cos(a) * .38, .855], m.timber, clock); tick.rotation.z = -a; }
    const hour = block([.04, .25, .02], [-.075, 8.93, .88], m.timber, clock); hour.rotation.z = .73;
    const minute = block([.026, .38, .02], [.13, 8.94, .89], m.timber, clock); minute.rotation.z = -1.0;

    // Low open rope shed on piles. The net is real crossed cord geometry.
    const shed = new T.Group(); shed.name = 'Waterfront rope shed'; shed.position.set(2.9, 1.45, 2.35); village.add(shed);
    block([2.7, .14, 2.4], [0, -.07, 0], m.darkWood, shed);
    for (const x of [-1.2, 1.2]) for (const z of [-1.03, 1.03]) beam([x, -1.9, z], [x, 1.95, z], .13, m.timber, shed);
    roof(shed, 2.5, 2.25, 1.90, .65, m.blueRoof);
    for (let i = 0; i < 9; i++) {
      const t = -1.05 + i * .255;
      beam([t, 1.60, 1.06], [Math.min(1.05, t + .28), .30, 1.08], .015, m.rope, shed, false);
      beam([-1.10, .34 + i * .15, 1.08], [1.10, .46 + i * .14, 1.06], .015, m.rope, shed, false);
    }
    barrel(shed, -.70, .05, -.53, .72); crate(shed, .52, .05, -.48, .45);
    for (let i = 0; i < 5; i++) { const coil = mesh(w._geo(new T.TorusGeometry(.30 - i * .025, .035, 5, 18)), m.rope, [.65, .08 + i * .06, .40], shed); coil.rotation.x = Math.PI / 2; }
    // Wharf with evenly supported joists and planks; the figure stands on its end.
    const dockTop = 1.39;
    // Broad, softly bevelled planks give the quay a single warm rhythm.
    const plankShape = new T.Shape(); plankShape.moveTo(-1.813, -.128);
    plankShape.lineTo(1.813, -.128); plankShape.lineTo(1.813, .128); plankShape.lineTo(-1.813, .128); plankShape.closePath();
    const plankBase = new T.ExtrudeGeometry(plankShape, { depth: .106, steps: 1, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 2, curveSegments: 1 });
    plankBase.rotateX(-Math.PI / 2); plankBase.translate(0, -.053, 0);
    w._geo(plankBase);
    for (let i=0;i<34;i++){
      const y=dockTop-i*.005+Math.sin(i*7.31)*.003,z=2+i*.30;
      const plank=mesh(plankBase,dockMaterials[(i*7+Math.floor(i/3))%4],[7,y,z]);
      plank.rotation.y=Math.sin(i*4.7)*.0017;
    }
    const dockHit = block([3.75, .30, 10.4], [7, 1.42, 6.9], mat('#ffffff', { transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    dockHit.castShadow = dockHit.receiveShadow = false; pick(dockHit, 'dock');
    const collar=w._geo(new T.CylinderGeometry(.153,.153,.092,12,1,true));
    const hood=w._geo(new T.CylinderGeometry(.058,.207,.153,8));
    for(const {x,y:z} of pierLights){
      block([.32,.076,.32],[x,1.89,z],m.metal);
      block([.238,.31,.238],[x,2.078,z],m.lamp);
      for(const dx of [-.121,.121])for(const dz of [-.121,.121])
        block([.028,.33,.028],[x+dx,2.08,z+dz],m.metal);
      mesh(hood,m.metal,[x,2.30,z]);
    }
    for (const x of [5.3, 8.7]) {
      beam([x, .91, 1.6], [x, .91, 12.1], .18, m.darkWood);
      for (let z = 2; z < 12.2; z += 2) {
        const pile = mesh(cylinder, m.timber, [x, .55, z]); pile.scale.set(.25, 2.45, .25);
        const cap = mesh(cylinder, m.endWood, [x, 1.8, z]); cap.scale.set(.33, .12, .33);
        mesh(collar,m.metal,[x,1.69,z]);
        mesh(collar,m.rope,[x,1.56,z]);
        mesh(collar,m.darkWood,[x,.44,z]).scale.y=3.2;
        // A clear opening by the fisherman lets the line swing beyond the pier.
        if(z<=8)for(let j=0;j<5;j++){
          const point=u=>[x,1.56-.62*u*(1-u),z+2*u];
          beam(point(j/5),point((j+1)/5),.045,m.rope,village,true);
        }
      }
      for(const z of [6,8,10])beam([x,.48,z],[x,1.09,z+1.85],.11,m.darkWood);
    }
    for (let i = 0; i < 5; i++) block([3.4, .14, .27], [7, 2.0 - i * .12, 1.1 + i * .26], m.wood);
    w.anchors.dock = V(7, 1.7, 9.5);
    crate(village, 8.1, 1.3, 8.0, .49); barrel(village, 8.05, 1.3, 9.0, .65);
    const basket = mesh(w._geo(new T.CylinderGeometry(.30, .24, .39, 14, 1, true)), m.rope, [5.9, 1.47, 10.4]);
    for (let i = 0; i < 4; i++) { const hoop = mesh(w._geo(new T.TorusGeometry(.25 + i * .012, .014, 4, 20)), m.darkWood, [5.9, 1.31 + i * .10, 10.4]); hoop.rotation.x = Math.PI / 2; }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; beam([5.9 + Math.cos(a) * .24, 1.28, 10.4 + Math.sin(a) * .24], [5.9 + Math.cos(a) * .30, 1.66, 10.4 + Math.sin(a) * .30], .013, m.worn, village, false); }
    for (let i = 0; i < 7; i++) { const fish = ball([5.75 + random() * .3, 1.61, 10.25 + random() * .28], [.13, .035, .045], m.glass); fish.rotation.y = random() * 3; }

    function person(x, y, z, rotation = 0, fishing = false) {
      const g = new T.Group(); g.name = fishing ? 'Fisher / articulated figure' : 'Harbour resident'; g.position.set(x, y, z); g.rotation.y = rotation; village.add(g);
      for (const side of [-1, 1]) {
        beam([side * .11, .08, .015], [side * .10, .70, 0], .13, m.trousers, g, false);
        block([.17, .13, .29], [side * .11, .07, .08], m.boots, g);
      }
      const torso = mesh(w._geo(new T.CylinderGeometry(.19, .24, .58, 10)), fishing ? m.blueCoat : m.greenCloth, [0, .94, 0], g); torso.scale.z = .68;
      beam([0, 1.16, 0], [0, 1.30, 0], .10, m.skin, g, false);
      ball([0, 1.43, .015], [.145, .19, .135], m.skin, g);
      ball([0, 1.43, .151], [.035, .045, .043], m.skin, g);
      for (const side of [-1, 1]) ball([side * .056, 1.48, .128], [.015, .013, .012], m.timber, g);
      const brim = mesh(circle, m.worn, [0, 1.60, .01], g); brim.scale.set(.53, .035, .45);
      const crown = mesh(w._geo(new T.CylinderGeometry(.14, .19, .16, 12)), m.worn, [0, 1.69, 0], g);
      block([.055, .40, .018], [0, .96, .143], m.creamShirt, g);
      const hands = fishing ? [[-.17, .99, .40], [.21, 1.10, .48]] : [[-.24, .76, .04], [.26, .76, .06]];
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1, elbow = [side * .27, fishing ? 1.02 : .94, fishing ? .20 : .02];
        beam([side * .20, 1.14, 0], elbow, .12, fishing ? m.blueCoat : m.greenCloth, g, false);
        beam(elbow, hands[i], .10, fishing ? m.blueCoat : m.greenCloth, g, false);
        ball(hands[i], [.064, .065, .075], m.skin, g);
      }
      window.HarborFigures.paintResident(w,g,fishing?0:x>0?1:2);
      if (fishing) {
        // Fisher and rod are separate rigid groups. Scene owns the cast motion
        // and its only fishing line; the tip marker always follows the real rod.
        g.userData.noBatch = true; motion.fisher = g;
        const pivot = new T.Group(); pivot.name = 'Fishing rod / hand pivot';
        pivot.position.set(.11, .99, .30); pivot.userData.noBatch = true; g.add(pivot);
        const tip = [.25, 1.29, 2.60];
        beam([0, 0, 0], [.16, .78, 1.39], .038, m.timber, pivot, false);
        beam([.16, .78, 1.39], tip, .023, m.timber, pivot, false);
        const reel = mesh(cylinder, m.metal, [.07, .08, .25], pivot); reel.rotation.z = Math.PI / 2; reel.scale.set(.11, .09, .11);
        mergeLocal(pivot);
        const marker = new T.Object3D(); marker.name = 'Fishing rod / line attachment'; marker.position.set(...tip); pivot.add(marker);
        motion.rodPivot = pivot; motion.rodGroup = pivot; motion.rodTipMarker = marker;
        g.updateWorldMatrix(true, true); motion.rodTip = marker.getWorldPosition(new T.Vector3());
      }
      return g;
    }
    person(6.35, 1.24, 10.7, .92, true); person(12.9, 2.10, .70, -.28); person(-11.8, 2.11, -.5, .75);
    motion.rodTip ||= V(6.7, 3.52, 13.55);

    // Moored working boat: an open hull, benches, small canvas shelter and fishing gear.
    const boat = new T.Group(); boat.name = 'Moored net boat'; boat.position.set(3.1, .42, 7.4); boat.rotation.y = -.13; village.add(boat);
    const hullShape = new T.Shape(); hullShape.moveTo(0, -2.1); hullShape.quadraticCurveTo(1.0, -.95, .82, 1.45); hullShape.quadraticCurveTo(0, 1.85, -.82, 1.45); hullShape.quadraticCurveTo(-1.0, -.95, 0, -2.1);
    const hole = new T.Path(); hole.moveTo(0, -1.72); hole.quadraticCurveTo(-.68, -.7, -.56, 1.17); hole.quadraticCurveTo(0, 1.48, .56, 1.17); hole.quadraticCurveTo(.68, -.7, 0, -1.72); hullShape.holes.push(hole);
    const hull = mesh(w._geo(new T.ExtrudeGeometry(hullShape, { depth: .43, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .045, bevelThickness: .04, curveSegments: 18 })), m.teal, [0, 0, 0], boat); hull.rotation.x = -Math.PI / 2; pick(hull, 'dock');
    for (let z = -1.0; z < 1.3; z += .30) block([1.08, .07, .27], [0, .04, z], m.darkWood, boat);
    for (const z of [-.75, .6]) block([1.36, .09, .27], [0, .48, z], m.worn, boat);
    for (const x of [-.62, .62]) beam([x, .48, .35], [x, 1.66, .35], .045, m.timber, boat);
    for (let i = 0; i < 5; i++) { const c = block([.27, .045, 1.34], [-.54 + i * .27, 1.70 + .08 * Math.sin(i / 4 * Math.PI), .45], i % 2 ? m.white : m.cloth, boat); c.rotation.z = -.06 * (i - 2); }
    for (const x of [-.9, .9]) { beam([x, .6, -.75], [x * 1.2, .40, 1.8], .035, m.worn, boat); const oar = block([.17, .055, .59], [x * 1.2, .40, 1.64], m.worn, boat); oar.rotation.x = .08; }
    for (let i = 0; i < 5; i++) { const net = mesh(w._geo(new T.TorusGeometry(.31 - i * .035, .035, 5, 16)), m.rope, [.12, .51 + i * .045, -.8], boat); net.rotation.x = Math.PI / 2; }
    crate(boat, .1, .12, .98, .37);
    beam([3.35, .78, 8.4], [5.3, 1.38, 8], .024, m.rope, village, false);

    // The red-white lighthouse is the town's silhouette and the delivery beacon.
    const lighthouse = new T.Group(); lighthouse.name = 'Lighthouse'; lighthouse.position.set(17, 2.0, 0); village.add(lighthouse);
    const base = mesh(circle, m.stone, [0, .15, 0], lighthouse); base.scale.set(3.5, .40, 3.5);
    const shaftHeight = 7.4;
    const moulding=w._geo(new T.CylinderGeometry(1,1,.088,32,1,true));
    function ledge(y,r,material){
      const ring=mesh(moulding,material,[0,y,0],lighthouse);
      ring.scale.set(r,1,r);
    }
    for (let band = 0; band < 6; band++) {
      const rb = 1.06 - band * .043, rt = rb - .043;
      const shaft = mesh(w._geo(new T.CylinderGeometry(rt, rb, shaftHeight / 6, 32)), band % 2 ? m.red : m.white, [0, .36 + (band + .5) * shaftHeight / 6, 0], lighthouse); pick(shaft, 'tower');
      if (band % 2 === 0 && band>0) windowFrame(lighthouse, 0, .70 + (band + .5) * shaftHeight / 6, rb + .012, .22, .45, true, false);
    }
    block([.61, 1.40, .08], [0, 1.02, 1.06], m.timber, lighthouse);
    block([.42,.49,.07],[0,1.35,1.12],m.lit,lighthouse);
    block([.84,.12,.31],[0,1.78,1.13],m.darkStone,lighthouse);
    for(const side of [-1,1])block([.105,1.42,.19],[side*.35,1.02,1.035],m.stone,lighthouse);
    for(let j=0;j<3;j++)block([1.13-.08*j,.13,.32],[0,.065+.12*j,1.76-.26*j],m.stone,lighthouse);
    ledge(.42,1.13,m.darkStone);
    ledge(7.59,.88,m.darkStone);
    mesh(w._geo(new T.CylinderGeometry(1.36,.86,.31,24)),m.stone,[0,7.72,0],lighthouse);
    ledge(8.08,.89,m.metal);
    ledge(9.16,1.16,m.metal);
    for(const y of [8.32,8.87])ledge(y,.68,m.endWood);
    const platform = mesh(circle, m.darkStone, [0, 7.94, 0], lighthouse); platform.scale.set(2.85, .18, 2.85);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; beam([Math.cos(a) * 1.27, 8.0, Math.sin(a) * 1.27], [Math.cos(a) * 1.27, 8.65, Math.sin(a) * 1.27], .045, m.white, lighthouse); }
    const galleryRail = mesh(w._geo(new T.TorusGeometry(1.27, .045, 5, 32)), m.white, [0, 8.65, 0], lighthouse); galleryRail.rotation.x = Math.PI / 2;
    const lens = mesh(w._geo(new T.CylinderGeometry(.64, .64, .96, 16)), m.lamp, [0, 8.6, 0], lighthouse); pick(lens, 'tower');
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; beam([Math.cos(a) * .82, 8.04, Math.sin(a) * .82], [Math.cos(a) * .82, 9.2, Math.sin(a) * .82], .06, m.timber, lighthouse); }
    const cap = mesh(w._geo(new T.ConeGeometry(1.13, .74, 24)), m.red, [0, 9.53, 0], lighthouse);
    beam([0, 9.90, 0], [0, 10.4, 0], .055, m.metal, lighthouse);
    ball([0,10.41,0],[.10,.11,.10],m.endWood,lighthouse);
    w.anchors.tower = V(17, 9.8, 0); motion.lighthouseLens = lens;
    // Three separately operable warm lights around the tower's viewing gallery.
    w.lamps = w.lamps || [];
    for (let i = 0; i < 3; i++) {
      const a = (-.5 + i * .5) * Math.PI, x = Math.sin(a) * .95, z = Math.cos(a) * .95;
      const lamp = block([.24, .38, .23], [x, 8.55, z], m.glass, lighthouse); pick(lamp, 'tower');
      const light = new T.PointLight('#ffd385', 0, 7, 2); light.position.set(17 + x, 10.55, z); w.scene.add(light); w.lamps.push({ mesh: lamp, light });
    }

    // The ribs share cloth-space coordinates as the sails rotate.
    const mill = new T.Group(); mill.name = 'Harbour grain mill'; mill.position.set(22, 2, -5.8); village.add(mill);
    mesh(w._geo(new T.CylinderGeometry(1.05, 1.54, 5.0, 12)), m.white, [0, 2.5, 0], mill);
    const millCap=w._geo(new T.ConeGeometry(1.55,1.8,12));
    const capUv=millCap.attributes.uv;
    for(let i=0;i<capUv.count;i++)capUv.setXY(i,capUv.getX(i)*14.,(1.-capUv.getY(i))*4.);
    mesh(millCap,m.blueRoof[1],[0,5.72,0],mill);
    block([.73, 1.66, .1], [0, .83, 1.52], m.timber, mill);
    windowFrame(mill, 0, 3.15, 1.24, .48, .70, false, false);
    const sails = new T.Group(); sails.position.set(0, 4.65, 1.6); sails.rotation.z = .24; sails.userData.noBatch = true; mill.add(sails);
    for (let blade = 0; blade < 4; blade++) {
      const arm = new T.Group(); arm.rotation.z = blade * Math.PI / 2; sails.add(arm);
      beam([0, .15, 0], [0, 3.25, 0], .13, m.timber, arm);
      block([.60, 2.0, .035], [.30, 2.03, -.02], m.sail, arm);
      for (const x of [.05, .60]) beam([x, 1.03, .03], [x, 3.03, .03], .045, m.worn, arm);
    }
    const hub = mesh(cylinder, m.worn, [0, 0, .10], sails); hub.scale.set(.46, .40, .46); hub.rotation.x = Math.PI / 2;
    mergeLocal(sails);
    motion.windmillSails = sails;

    // Three interactive vegetable beds share a tidy raised waterfront garden.
    const gardenY = 2.24;
    block([7.35, .32, 4.8], [-16, 2.00, 2.8], m.stone);
    for (const x of [-19.4, -16, -12.6]) for (const z of [.6, 4.9]) block([.42, 2.3, .42], [x, .9, z], m.darkStone);
    for (const [a, b] of [[-19.7, -12.3]]) rail(village, a, b, 2.18, 5.22, m.worn);
    // Six cupped, tapered leaves share a single rosette. Their center creases
    // catch the light while leaving the ivory root visible between the stems.
    const plantPositions = [], plantNormals = [], plantColors = [];
    for (let leaf = 0; leaf < 6; leaf++) {
      const angle=leaf*Math.PI/3,c=Math.cos(angle),s=Math.sin(angle);
      const color = (leaf % 2 ? m.leaf : m.leafLight).color;
      const point=(l,h,b)=>V(l*c-b*s,h+(leaf%2)*l*.27,l*s+b*c);
      const base=point(.018,.008,0),mid=point(.20,.36,0),tip=point(.39,.32,0);
      for(const side of [-1,1]){
        const edge=point(.215,.41,side*.122),end=point(.342,.38,side*.078);
        for(const tri of [[base,edge,mid],[edge,end,mid],[mid,end,tip]]){
          if(side<0)tri.reverse();
          const n=new T.Triangle(...tri).getNormal(V(0,0,0));
          for(const pt of tri){
            plantPositions.push(pt.x,pt.y,pt.z);plantNormals.push(n.x,n.y,n.z);
            const tone=pt===base?.53:pt===tip?1.19:1;
            plantColors.push(color.r*tone,color.g*tone,color.b*tone);
          }
        }
      }
    }
    const plantGeometry = w._geo(new T.BufferGeometry()); plantGeometry.setAttribute('position', new T.Float32BufferAttribute(plantPositions, 3)); plantGeometry.setAttribute('normal', new T.Float32BufferAttribute(plantNormals, 3)); plantGeometry.setAttribute('color', new T.Float32BufferAttribute(plantColors, 3));
    const plantMaterial = mat('#ffffff', { vertexColors: true, side:T.DoubleSide });
    const rootShape=w._geo(new T.LatheGeometry([[0,-.10],[.078,-.040],[.124,.116],[.111,.189],[.047,.231],[0,.231]].map(([r,y])=>new T.Vector2(r,y)),10));
    const furrow=w._geo(new T.CylinderGeometry(.16,.16,3.35,8,1,false,0,Math.PI));
    w.plants = [[], [], []];
    for (let plot = 0; plot < 3; plot++) {
      const x = -18.35 + plot * 2.35, z = 2.6;
      const soil = block([1.95, .16, 3.5], [x, gardenY, z], m.soil); pick(soil, 'garden-' + plot);
      for(const offset of [-.47,.47]){
        const mound=mesh(furrow,m.soil,[x+offset,gardenY+.077,z]);
        mound.quaternion.set(.5,.5,.5,.5);mound.scale.set(.36,1,2.14);
      }
      for (const side of [-1, 1]) {
        block([.10, .27, 3.7], [x + side * 1.0, gardenY + .02, z], m.worn);
        block([2.1, .27, .10], [x, gardenY + .02, z + side * 1.8], m.worn);
      }
      for (let row = 0; row < 4; row++) for (let col = 0; col < 2; col++) {
        const plant = new T.Group(); plant.position.set(x - .47 + col * .94, gardenY + .11, z - 1.22 + row * .80); plant.userData.noBatch = true; village.add(plant);
        mesh(plantGeometry, plantMaterial, [0, 0, 0], plant);
        const fruit = mesh(rootShape,m.fruit,[0,0,0],plant);fruit.visible = false;
        plant.userData.target = .001; plant.userData.fruit = fruit; plant.scale.setScalar(.001); w.plants[plot].push(plant);
      }
      w.anchors['garden-' + plot] = V(x, 2.65, z);
      const stakeX=x-.68;
      block([.078,.66,.08],[stakeX,2.58,.94],m.timber);
      pick(block([.45,.27,.05],[stakeX,2.82,.99],m.endWood),'garden-'+plot);
      for(let n=0;n<=plot;n++)block([.048,.14,.02],[stakeX+(n-plot*.5)*.10,2.82,1.02],m.timber);
    }
    w.anchors.garden = V(-16, 2.7, 2.7);
    // Courtyard pots, flowering planters and shaded lanes replace unused grass gaps.
    for (const [x, z] of [[-18.1, -1.3], [-9, -1.4], [2.2, -1.2], [14.7, -1], [6.2, -5.4]]) {
      const pot = mesh(w._geo(new T.CylinderGeometry(.29, .21, .46, 10)), m.red, [x, 2.30, z]);
      for (let i = 0; i < 7; i++) ball([x + (random() - .5) * .35, 2.63 + random() * .23, z + (random() - .5) * .35], [.14, .16, .13], i % 3 ? m.leaf : m.flower);
    }
    // Broad village trees grow between facades, shading the stone lanes. These
    // deliberately differ from the taller conifers on the surrounding cliffs.
    const crownGeometry = w._geo(window.makeHarborCrownGeometry?.() ?? new T.IcosahedronGeometry(1, 1));
    const crownColors = ['#4d733b','#648542','#79944a'].map(color => mat(color, {
      vertexColors: !!crownGeometry.attributes.color, roughness: .96
    }));
    crownColors.forEach(material => window.finishHarborCanopyMaterial?.(material));
    for (const [x, z, height] of [[-22.2, -.9, 3.7], [-13.4, -5.8, 4.2], [9.6, -3.7, 4.4], [15.5, -6.8, 4.7]]) {
      beam([x, 2, z], [x + .12, 2 + height - .8, z], .20, m.timber, village, false);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2 + .3, radius = .68 + random() * .24;
        const px = x + Math.cos(a) * radius, pz = z + Math.sin(a) * radius, py = 2 + height + (i % 2) * .38;
        beam([x + .06, 2 + height * .58, z], [px, py - .26, pz], .10, m.wood, village, false);
        const crown = mesh(crownGeometry, crownColors[i % 3], [px, py, pz]); crown.scale.set(1.03 + random() * .2, 1.05 + random() * .28, .94 + random() * .22); crown.rotation.y = a;
      }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const edging = mesh(stone, m.darkStone, [x + Math.cos(a) * .51, 2.09, z + Math.sin(a) * .51]); edging.scale.set(.22, .14, .19); }
    }
    // One depth-tested dot per source lets amber escape the panes without a
    // fullscreen bloom pass. The original opaque panes remain on small GPUs.
    if(!w.touchDevice){
      const dots=[],sizes=[];
      village.updateWorldMatrix(true,true);
      village.traverse(part=>{
        if(part.material!==m.lamp && part.material!==m.lit)return;
        const p=part.getWorldPosition(V(0,0,0));
        dots.push(p.x,p.y,p.z);
        sizes.push(part===lens?5.5:part.material===m.lamp?2.35:1.90);
      });
      const g=w._geo(new T.BufferGeometry());
      g.setAttribute('position',new T.Float32BufferAttribute(dots,3));
      g.setAttribute('diameter',new T.Float32BufferAttribute(sizes,1));
      const glow=w._mat(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{roomGlow:windowGlow,focal:{value:1},tick:{value:0}},
        vertexShader:`attribute float diameter;uniform float focal,tick;varying float strength;
          void main(){
            vec4 p=modelViewMatrix*vec4(position,1.);
            strength=diameter>3.?1.:diameter>2.?.67:.32;
            // Give each small oil flame its own gentle rhythm, without
            // pulsing the interiors or the three delivery beacons.
            if(diameter>2. && diameter<3.){
              float phase=tick*2.3+position.x+.61*position.z;
              strength*=1.+.076*sin(phase)+.045*sin(phase*1.69);
            }
            gl_PointSize=clamp(focal*diameter/max(.1,-p.z),1.,180.);
            p.z+=diameter>3.?.74:.18;
            gl_Position=projectionMatrix*p;
          }`,
        fragmentShader:`varying float strength;uniform float roomGlow;
          void main(){
            vec2 p=gl_PointCoord*2.-1.;
            float r=dot(p,p),halo=max(0.,1.-r);
            float alpha=strength*roomGlow*smoothstep(.28,.63,roomGlow)*.33*halo*halo/(1.+r*9.);
            gl_FragColor=vec4(1.,.39,.086,alpha);
          }`}));
      const flare=w.harborGlows=new T.Points(g,glow);
      flare.name='Lamplight in the valley air';flare.userData.harborRenderOnly=true;
      flare.onBeforeRender=(renderer,scene,camera)=>{
        const height=renderer.getRenderTarget()?.height||renderer.domElement.height;
        glow.uniforms.focal.value=height*.5*camera.projectionMatrix.elements[5];
        glow.uniforms.tick.value=w.elapsed;
      };
      w.scene.add(flare);
    }
    village.userData.layout = { waterY: .32, dock: [7, 9.5], lighthouse: [17, 0], windmill: [22, -5.8], garden: [-16, 2.7] };
    return village;
  };
})();
