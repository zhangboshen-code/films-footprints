/* Project the original window into four independently positioned outdoor surfaces.
   UVs use the top-left origin of the Blender beauty pass. */
(() => {
  'use strict';
  const folder = 'assets/alpine-window/';
  const vertex = `#version 300 es
  precision highp float;
  precision highp int;
  in vec2 grid;
  uniform mat3 camera;
  uniform int layer;
  uniform vec2 rows, shift;
  uniform float scale, dolly, clock;
  out vec2 uv;
  // Infrequent distant glides. Each span bends at the wrist, rolls and
  // projects through the same lens as the mountains. One instanced draw.
  void crossing() {
    float id=float(gl_InstanceID),t=mod(clock+1.,46.)-.52*id;
    float seed=id*3.835+floor((clock+1.)/46.)*1.9;
    float pace=t*.059;
    float x=pace-.04+.012*sin(t*.8+seed);
    float y=.26-.072*sin(2.4*pace+.35)+.012*sin(t*.98+seed)+.024*sin(seed);
    float z=55.+9.*sin(seed+t*.19)+6.*cos(t*.46);
    int v=gl_VertexID;
    float side=v<18?-1.:1.;
    int tri=v%18;
    float span=(float(tri/6)+float(int[6](0,1,1,0,1,0)[tri%6]))/3.;
    float trail=float(int[6](0,0,1,0,1,1)[tri%6]);
    float wave=smoothstep(.2,.85,sin(t*2.12+seed));
    float stroke=.34+.83*wave*sin(20.*t+seed-span*1.3);
    float sweep=.34*span*span;
    vec3 wing=vec3(side*span*cos(stroke),
                   -span*sin(stroke)+.20*span*span,
                   .27+span*.24-sweep-trail*(.54-.50*span));
    float roll=.24*cos(t*1.9+seed);
    wing.xy=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*wing.xy;
    float yaw=.4+.32*sin(t*.56+seed);
    wing.xz=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw))*wing.xz;
    float size=.31/(z+wing.z*.31-dolly);
    vec2 loc=vec2(x,y)+size*vec2(wing.x,(wing.y+.28*wing.z)*1.778);
    loc=.5+scale*((loc-.5)+shift*(1./40.-1./z))*z/(z-dolly);
    uv=vec2(.84-.003*z,.04*wing.y);
    gl_Position=vec4((loc*2.-1.)*vec2(1.,-1.),1.,1.);
  }
  void main() {
    if(layer==4){crossing();return;}
    float top = layer == 0 ? -.10 : rows.x;
    float bottom = layer != 1 ? 1.34 : rows.y;
    uv = vec2(mix(-.22, 1.22, grid.x), mix(top, bottom, grid.y));
    vec2 tex = 1. - abs(mod(uv, 2.) - 1.);
    vec3 cameraUV = camera * vec3(uv, 1.);
    vec2 resting = cameraUV.xy / cameraUV.z;
    // The relief falls away from the meadow through the valley; the highest
    // peaks and their sky remain effectively at infinity during a head turn.
    float z = 680.;
    if (layer == 1) {
      z = mix(150., 77., smoothstep(.26, .68, tex.y))
        + 11. * sin(tex.x * 9.0);
    } else if (layer == 2) {
      z = mix(49., 26., smoothstep(.46, .88, tex.y))
        - 6. * smoothstep(.55, .99, tex.x);
    } else if (layer == 3) {
      float recede = clamp((.97-uv.y)*2.05, 0., 1.);
      z = 11.6 + recede * 10.0 - 5.0 * (1.-smoothstep(.07,.27,tex.x)) * recede;
    }
    vec2 moved = .5 + scale * ((resting - .5) + shift * (1./40. - 1./z)) * z / (z-dolly);
    float w = cameraUV.z * (1.-dolly/z);
    gl_Position = vec4((moved * 2. - 1.) * vec2(1.,-1.) * w, w, w);
  }`;
  const fragment = `#version 300 es
  precision highp float;
  precision highp int;
  uniform sampler2D colour, regions;
  uniform int layer;
  uniform vec2 rows;
  uniform float clock, weather;
  in vec2 uv;
  out vec4 frag;
  vec2 mirror(vec2 q) {return 1. - abs(mod(q,2.)-1.);}
  vec4 ink(vec2 p) {
    vec2 q = mirror(p);
    return texture(colour, vec2(q.x,(q.y-rows.x)/(rows.y-rows.x)));
  }
  float hash(vec2 x) {return fract(sin(dot(x,vec2(125.4,78.41)))*43758.5453);}
  float noise(vec2 p) {
    vec2 i=floor(p), t=fract(p);t=t*t*(3.-2.*t);
    return mix(mix(hash(i),hash(i+vec2(1,0)),t.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),t.x),t.y);
  }
  float mist(vec2 p) {return noise(p)*.58+noise(p*2.04)*.29+noise(p*4.13)*.13;}
  void main() {
    if(layer==4){frag=vec4(vec3(.047,.093,.132)+uv.y,uv.x);return;}
    vec4 base=ink(uv);
    float skyWind = smoothstep(.505,1.,base.a);
    if (layer==0) base.a=1.;
    if (weather>.001) {
      vec2 q=mirror(uv);
      if (layer==0) {
        // Crossfade two advected cloud samples before their offsets wrap.
        float p=fract(clock/33.), b=fract(p+.5);
        vec2 wind=vec2(-.091,.006)*(.85+.23*sin(q.y*15.+clock*.14));
        vec4 aCloud=ink(uv+(p-.5)*wind), bCloud=ink(uv+(b-.5)*wind);
        vec3 a=mix(base.rgb,aCloud.rgb,smoothstep(.51,.74,aCloud.a));
        vec3 c=mix(base.rgb,bCloud.rgb,smoothstep(.51,.74,bCloud.a));
        base.rgb=mix(base.rgb,mix(a,c,
                     smoothstep(0.,.5,abs(p-.5))),skyWind);
        float rose=exp(-12.*length((q-vec2(.164,.369))*vec2(.36,1.)));
        base.rgb+=rose*vec3(.125,.061,.023)*(.90+.10*sin(.18*clock));
      } else if(layer==1 && base.a>.01) {
        // Diffuse sun hits snow only where the slowly moving cloud bank parts.
        float snow=smoothstep(.31,.69,base.b);
        float opening=noise(q*vec2(6.,13.)-vec2(clock*.055,0.));
        base.rgb+=snow*(opening-.30)*vec3(.114,.067,.027);
        float band=q.y-.476+.047*sin(13.*q.x+.4)+.007*sin(q.x*21.-clock*.22);
        if(abs(band)<.085){
          vec2 flow=vec2(13.*q.x-clock*.097,39.*band+.17*sin(clock*.4));
          float vapour=smoothstep(.31,.77,mist(flow))*exp(-700.*band*band);
          base.rgb=mix(base.rgb,vec3(.56,.66,.77),.245*vapour);
        }
      } else if (layer>=2) {
        vec3 masks=texture(regions,q).rgb;
        // Upwind needles and the grass immediately beneath them move at
        // different frequencies. The alpha edge moves with the ink impression.
        float tree=masks.r;
        float grass=masks.g;
        float wind=sin(clock*1.46+q.x*5.0);
        float ripple=sin(clock*2.9+q.y*20.+q.x*8.);
        float flexibility=smoothstep(0.,.35,.80-q.y);
        vec2 bent=uv-vec2((.0039*wind+.0006*ripple)*flexibility*tree,
                          .0004*ripple*tree);
        float wave=sin(q.x*84.+q.y*55.-clock*3.6);
        bent+=vec2(.0017,-.0006)*wave*grass;
        base=ink(bent);
        base.rgb*=1.+wave*grass*.071;
        if (layer==2) {
          // Suspended vapour belongs between the forest and the front pasture.
          vec2 valley=vec2((q.x-.84)/.14,(q.y-.603+(q.x-.84)*.27)/.053);
          float coverage=max(masks.b,exp(-2.*dot(valley,valley))*.86);
          if(coverage>.015){
            vec2 flow=q*vec2(29.,100.)+vec2(-clock*.20,clock*.095);
            vec2 rolled=flow+vec2(noise(flow*.41+2.)-.5,noise(flow*.35+7.)-.5)*1.95;
            float wisp=smoothstep(.34,.74,mist(rolled));
            base.rgb=mix(base.rgb, vec3(.44,.58,.72),coverage*(.025+.33*wisp));
          }
        }
      }
    }
    if(base.a<.002) discard;
    frag=base;
  }`;

  function makeProgram(gl) {
    const program = gl.createProgram(), shaders=[];
    try {
      for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
        const shader=gl.createShader(type);
        shaders.push(shader);
        gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(program,shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || shaders.map(s=>gl.getShaderInfoLog(s)).join(' '));
      }
      return program;
    } catch(error) {gl.deleteProgram(program);throw error;}
    finally {shaders.forEach(s=>gl.deleteShader(s));}
  }
  async function loadImage(name) {
    const image=new Image();
    image.decoding='async';
    image.src=folder+name+'.webp';
    await image.decode();
    return image;
  }
  window.createAlpineWindow=async function createAlpineWindow(gl) {
    const [projection,...images]=await Promise.all([
      fetch(folder+'projection.json').then(res=>{
        if(!res.ok) throw new Error('Alpine camera projection unavailable');
        return res.json();
      }), ...['sky','peaks','forest','meadow','weather'].map(loadImage)
    ]);
    if(gl.isContextLost())throw new Error('Window renderer context lost');
    const program=makeProgram(gl), vao=gl.createVertexArray();
    const vertices=gl.createBuffer(), indices=gl.createBuffer();
    const cols=52, rows=30, count=cols*rows*6;
    const grid=new Float32Array((cols+1)*(rows+1)*2), faces=new Uint16Array(count);
    let v=0,k=0;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++) {
      grid[v++]=i/cols;grid[v++]=j/rows;
      if(i===cols||j===rows)continue;
      const a=j*(cols+1)+i,b=a+cols+1;
      faces[k++]=a;faces[k++]=a+1;faces[k++]=b;faces[k++]=a+1;faces[k++]=b+1;faces[k++]=b;
    }
    const previousVao=gl.getParameter(gl.VERTEX_ARRAY_BINDING);
    const previousArrayBuffer=gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    const previousProgram=gl.getParameter(gl.CURRENT_PROGRAM);
    const active=gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0);
    const previousTexture=gl.getParameter(gl.TEXTURE_BINDING_2D);
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
    gl.bufferData(gl.ARRAY_BUFFER,grid,gl.STATIC_DRAW);
    const attrib=gl.getAttribLocation(program,'grid');gl.enableVertexAttribArray(attrib);
    gl.vertexAttribPointer(attrib,2,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,faces,gl.STATIC_DRAW);
    gl.useProgram(program);
    const names=['camera','colour','regions','layer','rows','scale','shift','dolly','clock','weather'];
    const loc=Object.fromEntries(names.map(name=>[name,gl.getUniformLocation(program,name)]));
    gl.uniformMatrix3fv(loc.camera,false,projection.camera);
    gl.uniform1i(loc.colour,0);gl.uniform1i(loc.regions,1);
    const prevFlip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
    const prevAlpha=gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    const maps=images.map(image=>{
      const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
      return tex;
    });
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,prevFlip);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,prevAlpha);
    gl.bindTexture(gl.TEXTURE_2D,previousTexture);gl.activeTexture(active);
    gl.bindVertexArray(previousVao);gl.bindBuffer(gl.ARRAY_BUFFER,previousArrayBuffer);gl.useProgram(previousProgram);
    return {
      draw({shiftX=0,shiftY=0,dolly=0,scale=1,elapsed=0,weather=true}) {
        gl.useProgram(program);gl.bindVertexArray(vao);
        // Only uncovered samples still have the far-plane clear depth.
        gl.disable(gl.CULL_FACE);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
        gl.disable(gl.BLEND);
        gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,maps[4]);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform2f(loc.shift,shiftX,shiftY);gl.uniform1f(loc.scale,scale);
        gl.uniform1f(loc.dolly,dolly);gl.uniform1f(loc.clock,elapsed);gl.uniform1f(loc.weather,weather?1:0);
        for(let i=0;i<4;i++){
          if(i===1) {gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);}
          gl.bindTexture(gl.TEXTURE_2D,maps[i]);
          gl.uniform1i(loc.layer,i);
          gl.uniform2fv(loc.rows,projection.layers[i].range);
          gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
          if(i===1 && weather && (elapsed+1)%46<22){
            gl.uniform1i(loc.layer,4);
            gl.drawArraysInstanced(gl.TRIANGLES,0,36,5);
          }
        }
        gl.disable(gl.BLEND);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(null);
      },
      dispose(){
        maps.forEach(tex=>gl.deleteTexture(tex));
        gl.deleteBuffer(vertices);gl.deleteBuffer(indices);gl.deleteVertexArray(vao);gl.deleteProgram(program);
      }
    };
  };
})();
