/* One shared, on-demand WebGL studio renders the archive's printed foil pouches. */
(() => {
  'use strict';

  const padding = 1.14;
  const pi = Math.PI;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const images = new Map();
  let studio = null;

  function loadImage(url) {
    if (!images.has(url)) {
      const image = new Image();
      image.decoding = 'async';
      const promise = new Promise((resolve, reject) => {
        image.onload = () => resolve(image);
        image.onerror = () => { images.delete(url); reject(new Error('Pack texture unavailable')); };
      });
      images.set(url, promise);
      image.src = url;
    }
    return images.get(url);
  }

  // Coordinates match the original printed sleeve: 800 x 1200 design space.
  function widthAt(y) {
    const t = clamp((y - .077) / .85, 0, 1);
    const swell = Math.pow(Math.sin(pi * t), .53);
    const shoulder = Math.exp(-Math.pow((t - .063) / .074, 2)) +
      Math.exp(-Math.pow((t - .937) / .08, 2));
    const margin = .025 + .018 * shoulder - .012 * swell +
      swell * (.005 * Math.sin(17 * y + .6) + .003 * Math.sin(37 * y));
    const notch = .02 * Math.max(0, 1 - Math.abs((y - .091) / .009));
    return [margin + notch, 1 - margin - .005 * swell * Math.sin(21 * y + .3), swell];
  }

  function profile(u, v) {
    const tooth = Math.abs(((u * 64) % 1) * 2 - 1);
    const top = .018 - tooth * .005 + .0015 * Math.sin(17 * u);
    const bottom = .983 + tooth * .004 + .0017 * Math.sin(13 * u);
    const y = top + v * (bottom - top);
    const [left, right, swell] = widthAt(y);
    const x = left + (right - left) * u;
    const belly = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), 3.1)), .68);
    const seamDepth = .004 + .038 * swell;
    return {u, y, x, swell, belly, seamDepth};
  }

  function surface(u, v, face) {
    const p = profile(u, v);
    const filled = p.belly * p.swell;
    const shoulder = .019 * Math.sin(pi * u) * Math.sin(6 * u + 3 * v) * p.swell;
    // The creases run from the shoulders into the heat seal. Their relief
    // tapers off before the print and vanishes at the shared side vertices.
    const margin = Math.min(u,1-u);
    const pinched = Math.exp(-(((Math.min(v,1-v)-.13)/.093)**2));
    const folds = .013*pinched*p.belly*Math.sin(29*u+v*4)*Math.cos(14*u-v*8);
    const gusset = .019*Math.sin(margin*56)*Math.exp(-margin*17)*p.swell;
    const fin = face === -1 ? .023*p.swell*Math.exp(-(((u-.448)/.013)**2)) : 0;
    const z = face * (p.seamDepth + filled * (face === 1 ? .264 : .217) + shoulder + folds + gusset + fin);
    const x = (p.x * 2 - 1) * (1 - .024 * p.swell);
    return [x, (1.5 - 3 * p.y), z, face === 1 ? p.x : 1 - p.x, p.y];
  }

  function sidePoint(edge, v, t) {
    const u = edge === -1 ? 0 : 1;
    const p = profile(u, v);
    const a = surface(u, v, 1);
    const seam = 1 - Math.abs(2 * t - 1);
    // The two sheets tuck in on either side of a thin outward-facing fin.
    const fold = .033 * Math.pow(seam, 4) - .016 * Math.sin(2 * pi * t) ** 2;
    return [a[0] + edge * fold * p.swell, a[1], p.seamDepth * (1 - 2 * t),
      t, p.y];
  }

  function unitCross(a, b) {
    const x = a[1] * b[2] - a[2] * b[1];
    const y = a[2] * b[0] - a[0] * b[2];
    const z = a[0] * b[1] - a[1] * b[0];
    const len = Math.hypot(x, y, z) || 1;
    return [x / len, y / len, z / len];
  }

  function geometry() {
    const vertices = [], triangles = [];
    const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    function patch(cols, rows, evalPoint, orientation, kind) {
      const start = vertices.length / 9;
      const points = [];
      for (let row = 0; row <= rows; row++) {
        for (let col = 0; col <= cols; col++) points.push(evalPoint(col / cols, row / rows));
      }
      const at = (c, r) => points[r * (cols + 1) + c];
      for (let row = 0; row <= rows; row++) {
        for (let col = 0; col <= cols; col++) {
          const p = at(col, row);
          const du = subtract(at(Math.min(cols, col + 1), row), at(Math.max(0, col - 1), row));
          const dv = subtract(at(col, Math.min(rows, row + 1)), at(col, Math.max(0, row - 1)));
          const n = orientation > 0 ? unitCross(dv, du) : unitCross(du, dv);
          vertices.push(p[0], p[1], p[2], n[0], n[1], n[2], p[3], p[4], kind);
          if (row < rows && col < cols) {
            const a = start + row * (cols + 1) + col, b = a + cols + 1;
            if (orientation > 0) triangles.push(a,b,a+1, a+1,b,b+1);
            else triangles.push(a,a+1,b, a+1,b+1,b);
          }
        }
      }
    }
    patch(128, 48, (u, v) => surface(u, v, 1), 1, 1);
    patch(128, 48, (u, v) => surface(u, v, -1), -1, -1);
    for (const edge of [-1, 1]) {
      patch(8, 48, (t, v) => sidePoint(edge, v, t), edge, 0);
    }
    for (const end of [0, 1]) {
      patch(128, 2, (u, t) => {
        const p = surface(u, end, 1);
        p[2] *= 1 - 2 * t;
        return p;
      }, end === 0 ? -1 : 1, 0);
    }
    return {vertices: new Float32Array(vertices), indices: new Uint16Array(triangles)};
  }

  const vertex = `
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec3 texFace;
    uniform vec4 turn;
    varying vec2 uv;
    varying float face;
    varying vec3 world, objectNormal;
    vec3 rotatePack(vec3 p) {
      vec3 q = vec3(turn.y*p.x+turn.x*p.z, p.y, -turn.x*p.x+turn.y*p.z);
      return vec3(q.x, turn.w*q.y-turn.z*q.z, turn.z*q.y+turn.w*q.z);
    }
    void main(){
      uv=texFace.xy; face=texFace.z; objectNormal=normal;
      world=rotatePack(position);
      float w=10.5-world.z;
      gl_Position=vec4(world.x*10.5/1.14,world.y*10.5/1.71,-world.z*w/3.0,w);
    }`;
  const fragment = `
    precision highp float;
    uniform sampler2D frontPrint, backPrint, foil;
    uniform vec4 turn;
    uniform vec2 light;
    uniform float hasNormal, edition;
    varying vec2 uv;
    varying float face;
    varying vec3 world, objectNormal;
    vec3 rotatePack(vec3 p) {
      vec3 q=vec3(turn.y*p.x+turn.x*p.z,p.y,-turn.x*p.x+turn.y*p.z);
      return vec3(q.x,turn.w*q.y-turn.z*q.z,turn.z*q.y+turn.w*q.z);
    }
    float strip(vec3 r, vec3 dir, vec3 widths) {
      vec3 d=(r-normalize(dir))/widths;
      return exp(-min(35.,dot(d*d,d*d)));
    }
    void main(){
      bool sheet=abs(face)>.5;
      float body=clamp((uv.y-.077)/.85,0.,1.);
      float swell=pow(max(0.,sin(3.14159*body)),.53);
      float edge=clamp(min(uv.x,1.-uv.x)*2.,0.,1.);
      float seal=1.-smoothstep(.072,.090,uv.y)+smoothstep(.902,.920,uv.y);
      vec3 n=normalize(objectNormal);
      vec3 ink=mix(vec3(.45,.40,.32),vec3(.32,.39,.42),step(1.5,edition));
      float plate=0.,varnish=0.;
      if(sheet) {
        float printU=clamp((uv.x-.023)/.954,0.,1.);
        printU-=(edition>4.5 ? .014 : .046)*sin(6.28318*printU)*swell;
        float printV=uv.y-.019*sin(6.28318*body)*(1.-edge*.45)+.008*sin(printU*3.14159)*swell;
        vec2 printUV=vec2(printU,printV);
        ink=face>0.?texture2D(frontPrint,printUV).rgb:texture2D(backPrint,printUV).rgb;
        if(edition>4.5) {
          // Keep faces and snow matte. Only the lettering and the perforated
          // darkroom borders pick up the narrow travelling light.
          float panel=smoothstep(.10,.28,edge)*smoothstep(.075,.108,printV)*(1.-smoothstep(.88,.93,printV));
          float lettering=face>0. ? step(printV,.41)*smoothstep(.66,.93,ink.r) : 0.;
          plate=panel*(1.-.76*lettering);
        } else if(edition>3.5) {
          // Pearl foil with a satin window for Milo's city and the reverse stills.
          float panel=smoothstep(.04,.19,edge)*smoothstep(.09,.155,printV)*(1.-smoothstep(.82,.91,printV));
          plate=panel*(face>0. ? mix(.46,1.,smoothstep(.29,.42,printV)) : .92);
        } else if(edition>2.5) {
          // Satin print across the face and the rear contact sheet. Let the
          // exposed gold edges and brush lettering take the moving highlights.
          float panel=smoothstep(.036,.14,edge)*smoothstep(.10,.17,printV)*(1.-smoothstep(.825,.9,printV));
          float titleGold=face>0. ? (1.-smoothstep(.32,.38,printV))*smoothstep(.61,.85,ink.g) : 0.;
          plate=panel*(1.-.8*titleGold);
          if(face>0.) ink+=titleGold*vec3(.045,.022,0.);
        } else if(face>0. && edition>.5) {
          if(edition<1.5) {
            vec2 radial=(printUV-vec2(.5,.65))/vec2(.442,.28);
            float frame=max(1.-smoothstep(.97,1.03,length(radial)),smoothstep(.575,.585,printV));
            plate=frame*smoothstep(.39,.40,printV)*(1.-smoothstep(.723,.733,printV))*
              smoothstep(.052,.066,printU)*(1.-smoothstep(.934,.948,printU));
          } else {
            vec2 box=abs(printUV-vec2(.5,.384))-vec2(.426,.194)+vec2(.14,.095);
            plate=1.-smoothstep(.98,1.04,length(max(box,vec2(0.))/vec2(.14,.095)));
          }
        }
        vec3 emboss=texture2D(foil,uv).rgb*2.-1.;
        emboss.xy*=mix(1.,.78,seal);
        vec3 mapped=normalize(vec3(emboss.x*face,emboss.y,emboss.z*face));
        // Keep the curved pouch normals at grazing incidence. The printed
        // title gets a lacquer coat while the photographic plate stays satin.
        float letter=dot(ink,vec3(.24,.66,.10));
        varnish=smoothstep(.59,.80,letter)*(1.-seal)*(1.-plate);
        float relief=mix(.64,.90,smoothstep(.07,.22,edge));
        n=normalize(mix(n,mapped,hasNormal*relief*smoothstep(.02,.085,edge)));
        if(face<0.) {
          float seam=printU-.56;
          vec2 fold=(vec2(seam)+vec2(.007,-.004))/vec2(.005,.006);
          float fin=exp(-fold.x*fold.x)-.73*exp(-fold.y*fold.y);
          n=normalize(n+vec3(fin*.66*swell,0.,0.));
        }
      }
      n=normalize(rotatePack(n));
      vec3 view=normalize(vec3(0.,0.,10.5)-world);
      vec3 r=reflect(-view,n);
      r.xy-=vec2(light.x*.105, light.y*.073);
      r=normalize(r);
      float large=strip(r,vec3(-.60,.27,.76),vec3(.26,.87,.50));
      float line=strip(r,vec3(.73,.12,.69),vec3(.095,.78,.41));
      float narrow=strip(r,vec3(-.35,.37,.87),vec3(.048,.71,.47));
      float ceiling=strip(r,vec3(.12,.76,.65),vec3(.76,.19,.50));
      float floorLight=strip(r,vec3(.07,-.63,.78),vec3(.48,.19,.44));
      float wrap=.5+.5*dot(n,normalize(vec3(-.45,.62,.72)));
      float env=.34+.14*(.5+.5*r.z)+.70*large+1.04*line+.29*narrow+.54*ceiling+.29*floorLight;
      float metal=sheet ? .51+.25*seal-.18*plate : .73;
      if(edition>2.5){
        metal-=.18*plate;
          if(!sheet) ink=edition>4.5 ? vec3(.39,.54,.78) : edition>3.5 ? vec3(.47,.76,.82) : vec3(.76,.46,.22);
      }
      float value=mix(.67+.40*wrap,.19+env*.97,metal);
      float grazing=1.-clamp(dot(n,view),0.,1.);
      float edgeLight=.055*grazing*grazing;
      vec3 shine=(max(0.,env-.67)*(.145+.075*seal-.054*plate)+edgeLight)*vec3(1.,.975,.927);
      vec3 color=ink*value+shine;
      // Coloured bounce from the cyan and rose halves of the existing set.
      // Keep the bright edge narrow so the ink colour stays faithful.
      vec3 rimTint=mix(vec3(.39,.75,1.),vec3(1.,.54,.69),smoothstep(-.55,.65,r.x));
      float rim=grazing*grazing*(.045+.18*abs(r.x));
      color+=rimTint*rim*(1.-plate*.78);
      float catchLight=strip(r,vec3(.22,.26,.93),vec3(.068,.52,.24));
      color+=vec3(1.,.94,.79)*varnish*(.085*catchLight+.065*narrow+.034*ceiling);
      if(sheet) {
        if(face<0.) color+=ink*(.04+.025*(1.-wrap))*(1.-seal);
        // Stamped aluminum scatters the strip lights over many fine ridges.
        float die=.55+.22*wrap+.18*large+.27*line+.14*ceiling+.08*floorLight;
        float gray=dot(ink,vec3(.299,.587,.114));
        vec3 crimp=mix(ink,vec3(gray),.22)*die+.058*min(env,1.25);
        crimp+=rimTint*(.036+.12*grazing)*max(0.,env-.42);
        color=mix(color,crimp,.89*seal);
      }
      gl_FragColor=vec4(color,1.);
    }`;

  function shader(gl, type, source) {
    const compiled = gl.createShader(type);
    gl.shaderSource(compiled, source);
    gl.compileShader(compiled);
    if (!gl.getShaderParameter(compiled, gl.COMPILE_STATUS)) {
      gl.deleteShader(compiled);
      throw new Error('Pack shader unavailable');
    }
    return compiled;
  }

  function setup(gl) {
    const program = gl.createProgram();
    const vs = shader(gl, gl.VERTEX_SHADER, vertex), fs = shader(gl, gl.FRAGMENT_SHADER, fragment);
    gl.attachShader(program, vs); gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Pack renderer unavailable');
    gl.useProgram(program);
    const mesh = geometry();
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    for (const [index, name] of ['position', 'normal', 'texFace'].entries()) {
      const loc = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 36, index * 12);
    }
    const indices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    const uniform = name => gl.getUniformLocation(program, name);
    ['frontPrint', 'backPrint', 'foil'].forEach((name, i) => gl.uniform1i(uniform(name), i));
    return {count: mesh.indices.length, turn: uniform('turn'), light: uniform('light'),
      normal: uniform('hasNormal'), edition: uniform('edition'),
      anisotropy: gl.getExtension('EXT_texture_filter_anisotropic')};
  }

  function texture(gl, gpu, source) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (!source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE,
        new Uint8Array([128, 128, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      return tex;
    }
    // Upload the original print on WebGL 2. Older browsers require POT
    // textures for mipmaps, so resample only on that fallback.
    let raster=source;
    if(!gl.texStorage2D) {
      raster=document.createElement('canvas');
      raster.width=source.width>=800?1024:512;raster.height=1024;
      const ctx=raster.getContext('2d');
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(source,0,0,raster.width,raster.height);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, raster);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (gpu.anisotropy) {
      const max = gl.getParameter(gpu.anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      gl.texParameterf(gl.TEXTURE_2D, gpu.anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, max));
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  function createStudio() {
    const surface = document.createElement('canvas');
    const options={alpha:true,antialias:true,depth:true,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'};
    const gl=surface.getContext('webgl2',options)||surface.getContext('webgl',options);
    if (!gl) return null;
    let gpu = setup(gl), frame = 0, lost = false, normal = null;
    const models = new Set(), pending = new Set(), textures = new Map();
    function getTexture(source) {
      if (!textures.has(source)) textures.set(source, texture(gl, gpu, source));
      return textures.get(source);
    }
    function render(model) {
      if (!model.front || !model.back || !model.card.isConnected || model.hidden) return;
      const {width,height}=model;
      if (!(width && height)) return;
      const scale = Math.min(Math.max(1, window.devicePixelRatio || 1), 1.75, 1080 / (height * padding));
      const w = Math.max(1, Math.round(width * padding * scale));
      const h = Math.max(1, Math.round(height * padding * scale));
      if (surface.width !== w || surface.height !== h) {
        surface.width = w; surface.height = h;
      }
      const [yaw, pitch, lx, ly] = model.pose;
      const rad = pi / 180, a = (yaw % 360) * rad, b = pitch * rad;
      const maps = [model.front, model.back, normal];
      maps.forEach((map, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, getTexture(map));
      });
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(gpu.turn, Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b));
      gl.uniform2f(gpu.light, lx, ly);
      gl.uniform1f(gpu.normal, normal ? 1 : 0);
      gl.uniform1f(gpu.edition, model.edition);
      gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0);
      if (model.canvas.width !== w || model.canvas.height !== h) {
        model.canvas.width = w; model.canvas.height = h;
      }
      // Replace the entire transparent frame in one composite operation.
      model.ctx.globalCompositeOperation='copy';
      model.ctx.drawImage(surface, 0, 0);
      if(!model.card.classList.contains('fp-model-ready')) model.card.classList.add('fp-model-ready');
    }
    function flush() {
      frame = 0;
      for (const model of pending) render(model);
      pending.clear();
    }
    function enqueue(model) {
      if (lost || model.hidden || !models.has(model)) return;
      pending.add(model);
      if (!frame) frame = requestAnimationFrame(flush);
    }
    surface.addEventListener('webglcontextlost', event => {
      event.preventDefault(); lost = true;
      cancelAnimationFrame(frame); frame = 0; pending.clear(); textures.clear();
      models.forEach(m => m.card.classList.remove('fp-model-ready'));
    });
    surface.addEventListener('webglcontextrestored', () => {
      try { gpu = setup(gl); lost = false; models.forEach(enqueue); } catch { /* DOM sleeve remains interactive. */ }
    });
    return {
      register(model) { models.add(model); },
      remove(model) {
        models.delete(model); pending.delete(model);
        for (const image of [model.front, model.back]) {
          if (image && textures.has(image) && !Array.from(models).some(m => m.front === image || m.back === image)) {
            if (!lost) gl.deleteTexture(textures.get(image));
            textures.delete(image);
          }
        }
        if (!models.size && !lost) { surface.width = surface.height = 1; }
      },
      setNormal(image) {
        if (normal !== image) { normal = image; models.forEach(enqueue); }
      },
      enqueue
    };
  }

  async function genericPrint(base, film, index) {
    const page = document.createElement('canvas');
    page.width = 800; page.height = 1200;
    const ctx = page.getContext('2d');
    ctx.drawImage(base, 0, 0, 800, 1200);
    const portrait = film.poster ? await loadImage(film.poster).catch(() => null) : null;
    ctx.fillStyle = '#263236';
    ctx.font = 'bold 32px Consolas, monospace';
    ctx.fillText('FILM ' + String(index + 1).padStart(2, '0'), 120, 316);
    ctx.font = 'bold 76px Georgia, "Microsoft YaHei", serif';
    ctx.fillText(film.title || '', 120, 435, 565);
    if (portrait) {
      const ratio = Math.min(555 / portrait.width, 405 / portrait.height);
      ctx.drawImage(portrait, 120, 565, portrait.width * ratio, portrait.height * ratio);
    }
    return page;
  }

  window.createFilmPack3D = function createFilmPack3D(card, film, index) {
    const body = card.querySelector('.fp-body');
    if (!body) return null;
    try { studio ||= createStudio(); } catch { return null; }
    if (!studio) return null;
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    if (!ctx) return null;
    canvas.className = 'fp-model';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;left:-7%;top:-7%;width:114%;height:114%;max-width:none;pointer-events:none;';
    card.append(canvas);
    const model = {card, canvas, ctx, front: null, back: null, pose: [0, 0, 0, 0], hidden: false};
    studio.register(model);
    let disposed = false;
    const stem = body.src.split('?')[0].replace(/-body\.webp$/, '');
    model.edition = ['blue','job','selfie','sideb'].includes(film.pack) ? 5 : film.pack === 'milo' ? 4 : ['one-more', 'moon', 'paradise'].includes(film.pack) ? 3 : stem.endsWith('/afterglow') ? 1 : stem.endsWith('/blue-hour') ? 2 : 0;
    const revision = '?v=31';
    const normalURL = new URL('foil-normal.webp' + revision, body.src).href;
    const normal = loadImage(normalURL).catch(() => null);
    const front = loadImage(stem + '-front.webp' + revision).then(image =>
      stem.endsWith('/silver') ? genericPrint(image, film, index) : image);
    Promise.all([front, loadImage(stem + '-back.webp' + revision), normal]).then(([front, back, emboss]) => {
      if (disposed) return;
      if (emboss) studio.setNormal(emboss);
      model.front = front; model.back = back;
      studio.enqueue(model);
    }).catch(() => {});
    const resize = new ResizeObserver(([entry]) => {
      model.width=entry.contentRect.width;model.height=entry.contentRect.height;
      studio.enqueue(model);
    });
    resize.observe(card);
    return {
      setPose(yaw, pitch = 0, lightX = 0, lightY = 0) {
        if (disposed) return;
        const next = [yaw, pitch, lightX, lightY];
        if (!next.every(Number.isFinite) || next.every((v, i) => Math.abs(v - model.pose[i]) < .001)) return;
        model.pose = next;
        studio.enqueue(model);
      },
      setHidden(hidden) {
        model.hidden = Boolean(hidden);
        canvas.hidden = model.hidden;
        if (model.hidden) card.classList.remove('fp-model-ready');
        else studio.enqueue(model);
      },
      dispose() {
        disposed = true;
        resize.disconnect(); studio.remove(model);
        card.classList.remove('fp-model-ready');
        canvas.remove();
      }
    };
  };
})();
