/* The physical housing is baked in Blender; only its live LED display is DOM. */
(() => {
  'use strict';
  const frame = document.querySelector('#composition');
  const camera = document.querySelector('#camera-move');
  const plate = document.querySelector('#studio-art');
  if (!frame || !camera || !plate) return;
  const abort = new AbortController();
  const listen = (target, name, action) => target.addEventListener(name, action, {signal: abort.signal});
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attributes = {}) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  };
  const clock = document.createElement('time');
  clock.id = 'desk-clock'; clock.className = 'desk-clock'; clock.hidden = true;
  clock.setAttribute('role', 'img'); clock.setAttribute('aria-live', 'off');
  const display = make('svg', {viewBox: '0 0 864 200', 'aria-hidden': 'true', focusable: 'false'});
  const face = make('g', {class: 'desk-clock-leds'});
  display.append(face); clock.append(display); camera.append(clock);
  const segments = [
    '16,8 70,8 79,17 70,26 16,26 7,17',
    '74,30 83,21 92,30 92,73 83,82 74,73',
    '74,93 83,84 92,93 92,136 83,145 74,136',
    '16,140 70,140 79,149 70,158 16,158 7,149',
    '0,93 9,84 18,93 18,136 9,145 0,136',
    '0,30 9,21 18,30 18,73 9,82 0,73',
    '16,74 70,74 79,83 70,92 16,92 7,83'
  ];
  const patterns = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];
  const groups = [], positions = [46, 153, 324, 431, 602, 709];
  positions.forEach(x => {
    const group = make('g', {transform: `translate(${x} 17)`});
    const paths = segments.map(points => make('polygon', {points, class: 'desk-clock-segment'}));
    group.append(...paths); face.append(group); groups.push(paths);
  });
  [287, 565].forEach(x => [69, 127].forEach(y => face.append(make('circle', {cx: x, cy: y, r: 7, class: 'desk-clock-colon'}))));
  let alignment = null, disposed = false, timer = 0;
  let projection = window.studioProjection || {scale: 1, offset: [0, 0]};
  let timeText = '';

  function hasCurrentPlate() {
    if (!plate.complete || !plate.naturalWidth) return false;
    try { return Number(new URL(plate.currentSrc || plate.src).searchParams.get('v')) >= 8; }
    catch { return false; }
  }
  function reveal() { clock.hidden = !alignment || !hasCurrentPlate(); }
  function updateTime() {
    clearTimeout(timer); timer = 0;
    if (disposed || document.hidden) return;
    const now = new Date();
    const text = [now.getHours(), now.getMinutes(), now.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
    if (text !== timeText) {
      const digits = text.replaceAll(':', '');
      groups.forEach((paths, index) => paths.forEach((path, segment) => {
        path.classList.toggle('is-on', patterns[Number(digits[index])][segment] === '1');
      }));
      timeText = text; clock.dataset.time = text;
      clock.dateTime = now.toISOString();
      clock.setAttribute('aria-label', `本地时间 ${text}`);
      clock.title = `本地时间 ${text}`;
      window.dispatchEvent(new Event('studio:clock'));
    }
    timer = setTimeout(updateTime, 1000 - Date.now() % 1000 + 8);
  }
  // Project the full LCD from the same four UV/depth vertices as the 3D mesh.
  const monitor=document.getElementById('studio-display');
  const lcd={width:1600,height:900,corners:[
    [.47450,.268333,.377586],[.739583,.280417,.419949],
    [.72925,.532917,.357779],[.475583,.514167,.315416]
  ]};
  function project(value) {
    if (value) projection = value;
    if (disposed) return;
    if (monitor) {
      pin(monitor,lcd);
      monitor.hidden=!hasCurrentPlate();
    }
    if (!alignment) return;
    pin(clock,alignment.screen);
    reveal();
  }
  function pin(surface,{width,height,corners}) {
    const scale = Number.isFinite(projection.scale) ? projection.scale : 1;
    const offset = Array.isArray(projection.offset) ? projection.offset : [0, 0];
    const points = corners.map(([u, v, depth]) => {
      const [x,y]=projection.project ? projection.project(u,v,depth) : [
        (u-.5+offset[0]*(depth-.4)/2)*scale+.5,
        (v-.5-offset[1]*(depth-.4)/2)*scale+.5
      ];
      return [x*frame.clientWidth,y*frame.clientHeight];
    });
    // Project the rectangle through its exact four corners, not a bounding box.
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = points;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const determinant = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(determinant) < .00001) { surface.hidden = true; return; }
    const g = (dx3 * dy2 - dx2 * dy3) / determinant;
    const h = (dx1 * dy3 - dx3 * dy1) / determinant;
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3;
    const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
    surface.style.width = `${width}px`; surface.style.height = `${height}px`;
    surface.style.transform = `matrix3d(${a / width},${d / width},0,${g / width},${b / height},${e / height},0,${h / height},0,0,1,0,${x0},${y0},0,1)`;
  }
  const resize = new ResizeObserver(() => project()); resize.observe(frame);
  listen(window, 'studio:projectionchange', event => project(event.detail));
  listen(plate, 'load', () => { project(); reveal(); });
  listen(plate, 'error', () => { clock.hidden = true; });
  listen(document, 'visibilitychange', updateTime);
  listen(window, 'pageshow', updateTime);
  listen(window, 'focus', updateTime);
  listen(window, 'studio:introchange', event => { if (!event.detail?.active) { updateTime(); project(window.studioProjection); } });
  function destroy() {
    if (disposed) return;
    disposed = true; clearTimeout(timer); abort.abort(); resize.disconnect(); clock.remove();
  }
  // The orbit view uses the same time, digit masks and alignment as the main
  // camera. Only update its emissive texture when a second actually changes.
  function drawLED(ctx) {
    ctx.fillStyle='#080d10';
    ctx.fillRect(0,0,864,200);
    ctx.save();
    ctx.fillStyle='#ffcc80';
    ctx.shadowColor='#ffad42';ctx.shadowBlur=8;
    const digits=timeText.replaceAll(':','');
    positions.forEach((x,i)=>{
      ctx.save();ctx.translate(x,17);
      segments.forEach((points,k)=>{
        if(patterns[Number(digits[i])]?.[k]==='1')ctx.fill(new Path2D('M'+points+'Z'));
      });
      ctx.restore();
    });
    for(const x of [287,565])for(const y of [69,127]){
      ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  window.StudioClock = {project, refresh: updateTime, destroy, drawLED};
  fetch('desk-clock-alignment.json?v=8', {signal: abort.signal}).then(response => {
    if (!response.ok) throw new Error('Clock alignment unavailable');
    return response.json();
  }).then(data => {
    if (disposed || !Array.isArray(data?.screen?.corners) || data.screen.corners.length !== 4) return;
    alignment = data; project(window.studioProjection); updateTime();
  }).catch(() => { clock.hidden = true; });
})();
