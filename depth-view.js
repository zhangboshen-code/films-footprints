// The room's depth mesh and exterior weather share the original camera UVs.
window.enableDeskDepth = async function enableDeskDepth(image, canvas, frame, markers, restoredState) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const weatherButton = document.querySelector('#weather');
  if (weatherButton) {
    weatherButton.disabled = true;
    weatherButton.setAttribute('aria-pressed', 'false');
    weatherButton.title = '风景动态正在载入';
  }
  function readPreference() {
    try {
      const saved = localStorage.getItem('ff-weather');
      return saved === 'on' || saved === 'off' ? saved : null;
    } catch { return null; }
  }
  // A saved choice is explicit, including values written by earlier versions.
  // System preferences govern only visitors who have not made a choice.
  const savedPreference = readPreference();
  let weatherPreference = savedPreference ?? restoredState?.weatherPreference ?? null;
  const gl = canvas.getContext('webgl2', {antialias: false, alpha: false, powerPreference: 'low-power'});
  if (!gl) {
    if (weatherButton) weatherButton.hidden = true;
    return;
  }
  async function loadImage(url) {
    async function attempt() {
      const asset = new Image();
      asset.src = url;
      await asset.decode();
      return asset;
    }
    try { return await attempt(); }
    catch {
      await new Promise(resolve => setTimeout(resolve, 250));
      return attempt();
    }
  }
  const weatherAssets = Promise.all([
    loadImage('assets/window-mask.png?v=8'),
    loadImage('assets/window-fog-mask.png?v=8'),
    loadImage('assets/window-regions.webp?v=16')
  ]).catch(() => null);
  let depth;
  try {
    [depth] = await Promise.all([loadImage('assets/studio-depth.png?v=51'), image.decode()]);
  } catch (error) {
    if (weatherButton) weatherButton.title = '风景动态暂不可用，请刷新重试';
    throw error;
  }
  const masks = await weatherAssets;
  const weatherAvailable = Boolean(masks);
  const vertexSource = `#version 300 es
    precision highp float;
    in vec2 uv;
    out vec2 imageUv;
    uniform sampler2D depthMap;
    uniform vec2 offset;
    uniform float projectionScale;
    void main() {
      imageUv = uv;
      float proximity = texture(depthMap, uv).r;
      vec2 position = (uv * 2. - 1.) * vec2(1., -1.);
      position += offset * (proximity - .4);
      gl_Position = vec4(position * projectionScale, .8 - proximity * 1.6, 1.);
    }`;
  const fragmentSource = `#version 300 es
    precision highp float;
    in vec2 imageUv;
    out vec4 color;
    uniform sampler2D room;
    uniform sampler2D windowMask;
    uniform sampler2D fogMask;
    uniform sampler2D regionMask; // R: sky, G: tree canopy, B: grass
    uniform float weather;
    uniform float elapsed;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 whole = floor(p), part = fract(p);
      part = part * part * (3. - 2. * part);
      return mix(mix(hash(whole), hash(whole + vec2(1., 0.)), part.x),
                 mix(hash(whole + vec2(0., 1.)), hash(whole + vec2(1., 1.)), part.x), part.y);
    }
    float mist(vec2 p) {
      return noise(p) * .57 + noise(p * 2.03) * .28 + noise(p * 4.07) * .15;
    }
    float driftingMist(vec2 uv, float time) {
      // Advection carries the wisps across the valley and slightly uphill.
      // Two independently evolving curl fields break up the plume, so it
      // thins and reforms instead of translating one fixed cloud photograph.
      vec2 flow = uv * vec2(27., 106.) + vec2(-time * .23, time * .13);
      vec2 curl = vec2(
        mist(flow * .42 + vec2(time * .047, 3.7)),
        mist(flow * .36 + vec2(8.3, -time * .061))
      ) - .5;
      vec2 rolled = flow + curl * vec2(2.1, 1.6);
      float body = smoothstep(.35, .71, mist(rolled));
      float threads = smoothstep(.42, .72,
        mist(rolled * vec2(.72, 1.65) + vec2(-time * .071, 5.1)));
      float erosion = smoothstep(.24, .71,
        mist(flow * .48 + vec2(time * .093, -time * .075)));
      return (body * .74 + threads * .26) * (.32 + erosion * .68);
    }
    float canopyCoverage(vec3 sampleColor) {
      // The fine mask contains antialiased gaps between needles. Bright blue
      // snow behind those gaps must never be treated as a moving branch.
      float luminance = dot(sampleColor, vec3(.2126, .7152, .0722));
      float darkFoliage = 1. - smoothstep(.12, .22, luminance);
      float greenFoliage = smoothstep(.80, 1., sampleColor.g / max(sampleColor.b, .012));
      return darkFoliage * greenFoliage;
    }
    vec3 driftLayer(vec2 uv, float phase, vec3 original) {
      // Dissolve before the drift offset wraps. Both samples must be sky.
      // This prevents window frames, mountains or plants from smearing.
      vec2 drift = vec2((phase - .5) * .09, (phase - .5) * -.002);
      vec2 source = uv - drift;
      float safeSky = texture(regionMask, source).r * texture(windowMask, source).r;
      safeSky = smoothstep(.76, 1., safeSky);
      return mix(original, texture(room, source).rgb, safeSky);
    }
    void main() {
      vec3 original = texture(room, imageUv).rgb;
      float window = smoothstep(.01, .99, texture(windowMask, imageUv).r) * weather;
      if (window < .001) { color = vec4(original, 1.); return; }
      vec3 regions = texture(regionMask, imageUv).rgb;
      float sky = smoothstep(.01, .99, regions.r);
      float tree = regions.g;
      float grass = regions.b;
      float valley = smoothstep(.01, .99, texture(fogMask, imageUv).r);
      // The existing photographed plume continues up the right forest slope,
      // beyond the narrow old mask that sat mostly behind the drafting lamp.
      // Follow that corridor, then let the optical window mask cut out every
      // indoor silhouette. This envelope never reaches the snowy rock face.
      vec2 rightValley = vec2((imageUv.x - .895) / .105,
        (imageUv.y - .525 + (imageUv.x - .84) * .20) / .035);
      float forestVeil = exp(-2.3 * dot(rightValley, rightValley));
      forestVeil *= smoothstep(.75, .81, imageUv.x);
      valley = max(valley, forestVeil * .88);
      // The snow and rock are a fixed, detailed photographic surface. Skip all
      // weather sampling there, also leaving GPU time for a native-size image.
      if (max(max(sky, tree), max(grass, valley)) < .001) {
        color = vec4(original, 1.); return;
      }
      float phase = fract(elapsed / 32.);
      float otherPhase = fract(phase + .5);
      float dissolve = smoothstep(0., .5, abs(phase - .5));
      vec3 clouds = mix(driftLayer(imageUv, phase, original),
                        driftLayer(imageUv, otherPhase, original), dissolve);
      vec3 result = mix(original, clouds, sky * window * .95);
      // Bend is a smooth geometric field, independent of leaf brightness or
      // the mask's high-frequency edges. The mask controls compositing only.
      if (tree > .01) {
        float flexibility = smoothstep(0., .34, .675 - imageUv.y);
        float gust = sin(elapsed * 1.65 + imageUv.x * 3.4);
        float branches = sin(elapsed * 2.9 + imageUv.y * 8. + imageUv.x * 5.);
        vec2 bend = vec2(.0055 * gust + .00060 * branches,
                         .00040 * sin(elapsed * 1.65 + imageUv.x * 3.4 + .6));
        vec2 source = imageUv - bend * flexibility;
        vec3 shifted = texture(room, source).rgb;
        float allowed = smoothstep(.02, .16, texture(regionMask, source).g) *
                        smoothstep(.80, 1., texture(windowMask, source).r);
        float foliage = min(canopyCoverage(original), canopyCoverage(shifted));
        float coverage = smoothstep(.015, .12, tree) * allowed * foliage * window;
        result = mix(result, shifted, coverage);
      }
      // Small blade displacement and changing reflected light form a wind wave.
      // All samples and destinations are constrained to grass, away from houses.
      if (grass > .01) {
        float gust = .72 + .28 * noise(imageUv * 20. - vec2(elapsed * .20, 0.));
        float wave = sin(imageUv.x * 96. + imageUv.y * 49. - elapsed * 3.9);
        float blades = sin(imageUv.x * 183. - imageUv.y * 101. + elapsed * 5.8);
        vec2 bend = vec2(.0028 * (wave * .78 + blades * .22),
                         .00090 * sin(imageUv.x * 96. + imageUv.y * 49. - elapsed * 3.9 + .8));
        vec2 source = imageUv - bend * grass * gust;
        float allowed = smoothstep(.02, .16, texture(regionMask, source).b) *
                        smoothstep(.80, 1., texture(windowMask, source).r);
        vec3 windlit = texture(room, source).rgb * (1. + wave * gust * grass * .15);
        result = mix(result, windlit, smoothstep(.015, .18, grass) * allowed * window);
      }
      // Blue-hour vapour catches the last light above the forest. Only its
      // density evolves: rock, trees behind it and indoor objects never slide.
      // The optical mask also occludes the lamp, monitor and desk correctly.
      if (valley > .001) {
        float wisps = driftingMist(imageUv, elapsed);
        float foreground = .6 + .4 * smoothstep(.65, .84, imageUv.x);
        float opacity = valley * window * foreground * (.014 + wisps * .43);
        vec3 vapour = mix(vec3(.38, .51, .61), vec3(.53, .64, .71), wisps);
        result = mix(result, vapour, opacity);
      }
      color = vec4(result, 1.);
    }`;
  const shaders = [], buffers = [], textures = [];
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(message);
    }
    shaders.push(shader);
    return shader;
  }
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program);
    shaders.forEach(shader => gl.deleteShader(shader));
    gl.deleteProgram(program);
    throw new Error(message);
  }
  gl.useProgram(program);
  const columns = 320, rows = 180, uvs = [], indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      uvs.push(column / columns, row / rows);
      if (column < columns && row < rows) {
        const index = row * (columns + 1) + column;
        indices.push(index, index + columns + 1, index + 1,
                     index + 1, index + columns + 1, index + columns + 2);
      }
    }
  }
  function uploadBuffer(type, data) {
    const buffer = gl.createBuffer();
    buffers.push(buffer);
    gl.bindBuffer(type, buffer);
    gl.bufferData(type, data, gl.STATIC_DRAW);
  }
  uploadBuffer(gl.ARRAY_BUFFER, new Float32Array(uvs));
  const attribute = gl.getAttribLocation(program, 'uv');
  gl.enableVertexAttribArray(attribute);
  gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
  uploadBuffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices));
  function attachTexture(name, unit, source, singleChannel = false) {
    const texture = gl.createTexture();
    textures.push(texture);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const format = singleChannel ? gl.RED : gl.RGB;
    const internalFormat = singleChannel ? gl.R8 : gl.RGB;
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, format, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 1, 1, 0, format, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
    return texture;
  }
  const colorTexture = attachTexture('room', 0, image);
  // A full-resolution plate needs correct downsampling on smaller screens.
  // Mipmaps avoid sparkling rock/grass detail; they do not invent sharpness.
  function finishColorUpload() {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  finishColorUpload();
  attachTexture('depthMap', 1, depth, true);
  attachTexture('windowMask', 2, masks?.[0], true);
  attachTexture('fogMask', 3, masks?.[1], true);
  attachTexture('regionMask', 4, masks?.[2]);
  const uniforms = Object.fromEntries(
    ['offset', 'projectionScale', 'weather', 'elapsed'].map(name => [name, gl.getUniformLocation(program, name)])
  );
  gl.enable(gl.DEPTH_TEST);
  const events = new AbortController();
  const listen = (target, type, callback) => target.addEventListener(type, callback, {signal: events.signal});
  let targetX = 0, targetY = 0, x = 0, y = 0;
  let animationFrame = 0, previousTime = 0, nextFrameTime = 0;
  let frameWidth = frame.clientWidth, frameHeight = frame.clientHeight;
  const frameInterval = 1000 / 30;
  let elapsed = restoredState?.elapsed || 0;
  let introBlendStart = -Infinity;
  let inViewport = true, stopped = false;
  const maxBufferEdge = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const maxBufferPixels = 3840 * 2160;
  const weatherActive = () => weatherAvailable &&
    (weatherPreference === 'on' || (weatherPreference === null && !reducedMotion.matches));
  const introActive = () => Boolean(window.StudioIntro?.active || document.documentElement.classList.contains('intro-candidate'));
  const canDraw = () => !stopped && !document.hidden && inViewport &&
    !introActive() &&
    !gl.isContextLost() && !document.querySelector('dialog[open]') &&
    ((finePointer.matches && !reducedMotion.matches) || weatherActive());
  function publishProjection(scale, offsetX, offsetY) {
    const previous = window.studioProjection;
    if (previous && Math.abs(previous.scale - scale) < 1e-7 &&
        Math.abs(previous.offset[0] - offsetX) < 1e-7 &&
        Math.abs(previous.offset[1] - offsetY) < 1e-7) return;
    const projection = {scale, offset: [offsetX, offsetY]};
    window.studioProjection = projection;
    window.dispatchEvent(new CustomEvent('studio:projectionchange', {detail: projection}));
  }
  function resetMarkers() {
    for (const [button, item] of markers) {
      button.style.left = item.x * 100 + '%';
      button.style.top = item.y * 100 + '%';
    }
    publishProjection(1, 0, 0);
  }
  function updateButton() {
    if (!weatherButton) return;
    weatherButton.disabled = !weatherAvailable;
    weatherButton.setAttribute('aria-pressed', String(weatherActive()));
    weatherButton.title = !weatherAvailable ? '风景动态暂不可用，请刷新重试' :
      reducedMotion.matches && weatherPreference !== 'on' ? '系统已减少动态，点击可开启并记住窗景动态' :
      weatherActive() ? '暂停流云、林间雾气与草木的风' : '开启流云、林间雾气与草木的风';
  }
  function stopFrames() {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    previousTime = nextFrameTime = 0;
  }
  function queue() {
    if (animationFrame || !canDraw()) return;
    animationFrame = requestAnimationFrame(draw);
  }
  function draw(now) {
    animationFrame = 0;
    if (!canDraw()) { previousTime = nextFrameTime = 0; return; }
    // Throttle on display timestamps instead of adding a 33ms timer before
    // the next display refresh (which often turned 30fps into 20fps).
    if (nextFrameTime && now + .5 < nextFrameTime) { queue(); return; }
    nextFrameTime = !nextFrameTime || now - nextFrameTime >= frameInterval
      ? now + frameInterval : nextFrameTime + frameInterval;
    // Keep wind at wall-clock speed on slower GPUs too. Visibility/dialog
    // pauses reset previousTime, so resuming never advances through paused time.
    const delta = previousTime ? (now - previousTime) / 1000 : 0;
    previousTime = now;
    if (weatherActive()) elapsed += delta;
    const ease = 1 - Math.exp(-Math.min(delta || 1 / 30, .1) * 10);
    x += (targetX - x) * ease;
    y += (targetY - y) * ease;
    // Match real display pixels up to the 4K source instead of stretching a
    // 2200px canvas across a high-DPI or large desktop display. Bound by actual
    // source and GPU capacity; allocating extra pixels cannot restore detail.
    const scale = Math.min(devicePixelRatio || 1, 2,
      image.naturalWidth / frameWidth, image.naturalHeight / frameHeight,
      maxBufferEdge / Math.max(frameWidth, frameHeight),
      Math.sqrt(maxBufferPixels / (frameWidth * frameHeight)));
    const width = Math.round(frameWidth * scale), height = Math.round(frameHeight * scale);
    if (width < 1 || height < 1) return;
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width; canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    const parallax = finePointer.matches && !reducedMotion.matches;
    // Match the movie's camera until its overlay is gone, then ease into the
    // small overscan needed for interactive parallax without doubled edges.
    const introProgress = Math.max(0, Math.min(1, (now - introBlendStart) / 480));
    const introBlend = introProgress * introProgress * (3 - 2 * introProgress);
    const offsetX = parallax ? x * .014 * introBlend : 0;
    const offsetY = parallax ? -y * .012 * introBlend : 0;
    const projectionScale = parallax ? 1 + .018 * introBlend : 1;
    gl.uniform2f(uniforms.offset, offsetX, offsetY);
    gl.uniform1f(uniforms.projectionScale, projectionScale);
    gl.uniform1f(uniforms.weather, weatherActive() ? 1 : 0);
    gl.uniform1f(uniforms.elapsed, elapsed);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    canvas.classList.add('ready');
    publishProjection(projectionScale, offsetX, offsetY);
    for (const [button, item] of markers) {
      const dx = parallax ? ((item.x - .5) * .018 + x * .007 * (item.depth - .4)) * introBlend : 0;
      const dy = parallax ? ((item.y - .5) * .018 + y * .006 * (item.depth - .4)) * introBlend : 0;
      button.style.left = (item.x + dx) * 100 + '%';
      button.style.top = (item.y + dy) * 100 + '%';
    }
    if (weatherActive() || (parallax && introProgress < 1) || Math.abs(x - targetX) + Math.abs(y - targetY) > .002) queue();
    else previousTime = nextFrameTime = 0;
  }
  function sync() {
    updateButton();
    stopFrames();
    if (reducedMotion.matches) x = y = targetX = targetY = 0;
    if ((reducedMotion.matches || !finePointer.matches) && !weatherActive()) {
      canvas.classList.remove('ready');
      x = y = targetX = targetY = 0;
      resetMarkers();
    }
    queue();
  }
  listen(image, 'load', () => {
    if (gl.isContextLost()) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colorTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    finishColorUpload();
    queue();
  });
  listen(frame, 'pointermove', event => {
    if (introActive() || reducedMotion.matches || !finePointer.matches || event.pointerType === 'touch' ||
        document.querySelector('dialog[open]')) return;
    const rect = frame.getBoundingClientRect();
    targetX = (event.clientX - rect.left) / rect.width * 2 - 1;
    targetY = (event.clientY - rect.top) / rect.height * 2 - 1;
    queue();
  });
  listen(frame, 'pointerleave', () => { targetX = targetY = 0; queue(); });
  listen(reducedMotion, 'change', sync);
  listen(finePointer, 'change', sync);
  listen(document, 'visibilitychange', sync);
  listen(window, 'studio:introchange', event => {
    if (!event.detail.active) introBlendStart = performance.now() + 280;
    x = y = targetX = targetY = 0;
    canvas.classList.remove('ready');
    resetMarkers();
    sync();
  });
  listen(window, 'pageshow', sync);
  listen(window, 'storage', event => {
    if (event.key === 'ff-weather' || event.key === null) {
      weatherPreference = readPreference();
      sync();
    }
  });
  if (weatherButton) listen(weatherButton, 'click', () => {
    weatherPreference = weatherActive() ? 'off' : 'on';
    try { localStorage.setItem('ff-weather', weatherPreference); } catch {}
    sync();
  });
  listen(canvas, 'webglcontextlost', event => {
    event.preventDefault();
    canvas.classList.remove('ready');
    if (weatherButton) {
      weatherButton.disabled = true;
      weatherButton.setAttribute('aria-pressed', 'false');
      weatherButton.title = '正在恢复风景动态';
    }
    resetMarkers();
    stopFrames();
  });
  listen(canvas, 'webglcontextrestored', () => {
    const state = {weatherPreference, elapsed};
    // The old GPU objects were already released with the lost context. Their
    // handles are invalid in the restored context and must not be deleted here.
    cleanup(true);
    window.enableDeskDepth(image, canvas, frame, markers, state).catch(() => {
      if (!weatherButton) return;
      weatherButton.disabled = true;
      weatherButton.setAttribute('aria-pressed', 'false');
      weatherButton.title = '风景动态暂不可用，请刷新重试';
    });
  });
  const resizeObserver = new ResizeObserver(() => {
    // Marker styles change each draw; measure only when the actual frame
    // resizes instead of forcing layout again on the following animation frame.
    frameWidth = frame.clientWidth;
    frameHeight = frame.clientHeight;
    queue();
  });
  resizeObserver.observe(frame);
  const visibilityObserver = new IntersectionObserver(entries => {
    inViewport = entries[0].isIntersecting;
    sync();
  });
  visibilityObserver.observe(frame);
  const dialogObserver = new MutationObserver(sync);
  dialogObserver.observe(document.body, {subtree: true, attributes: true, attributeFilter: ['open']});
  function cleanup(contextWasLost = false) {
    stopped = true;
    stopFrames();
    events.abort();
    resizeObserver.disconnect();
    visibilityObserver.disconnect();
    dialogObserver.disconnect();
    canvas.classList.remove('ready');
    resetMarkers();
    if (!contextWasLost) {
      textures.forEach(texture => gl.deleteTexture(texture));
      buffers.forEach(buffer => gl.deleteBuffer(buffer));
      shaders.forEach(shader => gl.deleteShader(shader));
      gl.deleteProgram(program);
    }
  }
  sync();
  return cleanup;
};
