/* The indoor pass uses the physical Blender surfaces and five calibrated views:
   the full-size studio photograph and four nearby cameras for disocclusion. */
(() => {
  'use strict';
  const vs = `#version 300 es
    precision highp float;
    layout(location=0) in vec2 packedUv;
    layout(location=1) in float packedDepth;
    layout(location=2) in vec4 paint;
    uniform vec4 camera;
    out vec3 reference;
    out vec4 material;
    void main() {
      vec2 uv=.5+packedUv/12000.;
      float z=packedDepth/1024.;
      reference=vec3((uv-.5)*z,z);
      material=paint;
      float w=z-camera.z;
      vec2 xy=(reference.xy+camera.xy*(z/40.-1.))*camera.w;
      gl_Position=vec4(xy*vec2(2.,-2.),1.0080321*w-.4016064,w);
    }`;
  const fs = `#version 300 es
    precision highp float;
    in vec3 reference;
    in vec4 material;
    uniform vec4 camera;
    uniform sampler2D plate, originalDepth, sideViews;
    out vec4 result;
    void main() {
      float z=reference.z;
      vec2 uv=.5+reference.xy/z;
      vec3 center=texture(plate,uv).rgb;
      if(material.a>.998) {
        // The complete, perspective-matched LCD is composited with the desk clock.
        float band=material.x+.21*material.y-.28+camera.x*1.9;
        center+=vec3(.028,.044,.058)*exp(-19.*band*band)*(.86-.65*material.y);
        result=vec4(center,1.);return;
      }
      if(material.a>.992) {
        // Coated optics catch the window and the desk lamp on opposite sides.
        vec2 p=(material.rg-.5)*2.;
        vec2 sky=(p+vec2(.31,.38)-camera.xy*1.6)*vec2(2.1,5.2);
        vec2 key=(p-vec2(.44,.20)+camera.xy*1.8)*vec2(6.4,4.8);
        float ring=abs(length(p+camera.xy*.58)-.72);
        vec3 coating=vec3(.16,.32,.42)*exp(-dot(sky,sky))
          +vec3(.48,.32,.16)*exp(-dot(key,key))
          +vec3(.046,.14,.20)*(1.-smoothstep(.012,.086,ring));
        result=vec4(center+coating,1.);return;
      }
      float seen=12.8-7.1*texture(originalDepth,uv).r;
      // A previously hidden triangle would project the foreground object's
      // photograph onto itself. Reproject our four real auxiliary views there.
      float blocked=smoothstep(.035,.105,abs(clamp(z,5.7,12.8)-seen));
      if (any(lessThan(uv,vec2(0.))) || any(greaterThan(uv,vec2(1.)))) blocked=1.;
      bool reflective=material.a>.01 && dot(camera.xy,camera.xy)>.00002;
      if (blocked<.002 && !reflective) {result=vec4(center,1.);return;}
      vec3 sum=vec3(0.);
      vec3 atView=vec3(0.);
      float total=0.,viewWeight=0.;
      vec2 angle=clamp(camera.xy/vec2(.37,.17),-1.,1.);
      for(int i=0;i<4;i++){
        vec2 tile=vec2(i%2,i/2);
        vec2 shifted=uv-(tile*2.-1.)*vec2(.37,.17)/z;
        if(any(lessThan(shifted,vec2(.0008))) || any(greaterThan(shifted,vec2(.9992)))) continue;
        vec4 backup=textureLod(sideViews,.5*(tile+shifted),0.);
        float error=abs(z-(17.-12.*backup.a));
        float weight=1.-smoothstep(.07,.24,error);
        sum+=weight*backup.rgb;
        total+=weight;
        if(reflective){
          vec2 blend=1.+(tile*2.-1.)*angle;
          float at=weight*blend.x*blend.y;
          atView+=at*backup.rgb;viewWeight+=at;
        }
      }
      vec3 uncovered=total>.02 ? sum/total : material.rgb;
      // Estimate the angular change, never the base albedo, from the four
      // photographed reflections. Ignore the estimate near occluding edges.
      if(reflective && total>3.6 && viewWeight>.4){
        vec3 delta=atView/viewWeight-uncovered;
        center+=clamp(delta,vec3(-.065),vec3(.065))*material.a;
      }
      result=vec4(mix(center,uncovered,blocked),1.);
    }`;
  async function readMesh(){
    const response=await fetch('assets/desk-surfaces.gz?v=51');
    if(!response.ok) throw new Error('Studio mesh unavailable');
    let data=await response.arrayBuffer();
    if(new Uint8Array(data)[0]===31) {
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
      data=await new Response(stream).arrayBuffer();
    }
    const view=new DataView(data);
    if(view.getUint32(0)!==0x46465332) throw new Error('Unknown studio geometry');
    const count=view.getUint32(4,true), size=view.getUint32(8,true);
    const start=12+count*10;
    const indices=count<65536 ? new Uint16Array(data,start,size) : new Uint32Array(data,start,size);
    return {vertices:new Uint8Array(data,12,count*10),indices};
  }
  function getImage(src) {
    const im=new Image();
    im.src=src;return im.decode().then(()=>im);
  }
  function shade(gl,type,source) {
    const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){
      const message=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw new Error(message);
    }
    return sh;
  }
  window.createDeskGeometry=async function createDeskGeometry(gl,image,depth,checkRevision) {
    const mode=im=>/studio-day\./i.test(im.currentSrc || im.src) ? 'day' : 'night';
    const sideImages=new Map();
    function sideImage(key) {
      if(!sideImages.has(key)){
        sideImages.set(key,getImage('assets/desk-sides-'+key+'.webp?v=51').catch(error=>{
          sideImages.delete(key);throw error;
        }));
      }
      return sideImages.get(key);
    }
    let selected=mode(image),uploaded=selected,disposed=false;
    async function decodePlate(){
      for(;;){
        const src=image.src;
        try{await image.decode();}catch(err){if(image.src===src)throw err;}
        if(image.src===src)return;
      }
    }
    const [mesh]=await Promise.all([readMesh(),sideImage(selected),decodePlate(),depth.decode()]);
    let initialSide;
    do {
      uploaded=selected=mode(image);
      [initialSide]=await Promise.all([sideImage(selected),decodePlate()]);
    } while(mode(image)!==selected);
    checkRevision();
    if(gl.isContextLost()) throw new Error('Studio graphics context lost');
    const buffers=[],textures=[],shaders=[];
    const vao=gl.createVertexArray(),program=gl.createProgram();
    function dispose() {
      disposed=true;
      if(gl.isContextLost()) return;
      for(const item of buffers) gl.deleteBuffer(item);
      for(const item of textures) gl.deleteTexture(item);
      for(const item of shaders) gl.deleteShader(item);
      gl.deleteVertexArray(vao);gl.deleteProgram(program);
    }
    function buffer(type,data) {
      const buf=gl.createBuffer();buffers.push(buf);
      gl.bindBuffer(type,buf);gl.bufferData(type,data,gl.STATIC_DRAW);
    }
    function upload(tex,source,format,inside,mips) {
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,inside,format,gl.UNSIGNED_BYTE,source);
      if(mips) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }
    function texture(source,format,inside,mips=false) {
      const tex=gl.createTexture();textures.push(tex);upload(tex,source,format,inside,mips);return tex;
    }
    try{
      for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
        const sh=shade(gl,type,source);shaders.push(sh);gl.attachShader(program,sh);
      }
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);gl.bindVertexArray(vao);
      buffer(gl.ARRAY_BUFFER,mesh.vertices);
      buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices);
      gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.SHORT,false,10,0);
      gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.UNSIGNED_SHORT,false,10,4);
      gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,4,gl.UNSIGNED_BYTE,true,10,6);
      gl.bindVertexArray(null);
      const count=mesh.indices.length, ix=mesh.indices.BYTES_PER_ELEMENT===2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
      const color=texture(image,gl.RGB,gl.RGB8,true), z=texture(depth,gl.RED,gl.R8);
      const alternate=texture(initialSide,gl.RGBA,gl.RGBA8);
      const camera=gl.getUniformLocation(program,'camera');
      ['plate','originalDepth','sideViews'].forEach((name,i)=>gl.uniform1i(gl.getUniformLocation(program,name),i));
      async function setPlate(im) {
        upload(color,im,gl.RGB,gl.RGB8,true);
        const key=mode(im);
        selected=key;
        if(uploaded===key) return;
        try {
          const target=await sideImage(key);
          if(!disposed && !gl.isContextLost() && selected===key && uploaded!==key){
            upload(alternate,target,gl.RGBA,gl.RGBA8,false);uploaded=key;
          }
        } catch { /* The primary plate reflects the new light even offline. */ }
      }
      function draw({shiftX,shiftY,dolly,scale}) {
        gl.useProgram(program);gl.bindVertexArray(vao);
        gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
        gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
        gl.uniform4f(camera,shiftX,shiftY,dolly,scale);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,color);
        gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,z);
        gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,alternate);
        gl.drawElements(gl.TRIANGLES,count,ix,0);
        gl.bindVertexArray(null);
      }
      return {draw,setPlate,dispose};
    }catch(error){dispose();throw error;}
  };
})();

