/* An atlas-backed projection of the neon field for first paint and 2D devices. */
(() => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+=<>?!';
  const palette = ['#a6f3fa', '#ea6fe0', '#6fd6f7', '#d351b6', '#5aaef0'];
  const tile = 48;
  const tau = Math.PI * 2;
  const clamp = value => Math.max(0, Math.min(1, value));

  function glyphAtlas() {
    const atlas = document.createElement('canvas');
    atlas.width = tile * alphabet.length;
    atlas.height = tile * palette.length;
    const ctx = atlas.getContext('2d');
    if (!ctx) return null;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '500 25px ui-monospace, Consolas, monospace';
    palette.forEach((color, row) => {
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 5;
      for (let i = 0; i < alphabet.length; i++) {
        ctx.fillText(alphabet[i], tile * (i + .5), tile * (row + .5) + 1);
      }
    });
    return atlas;
  }

  function seedLayers(width, height) {
    let seed = 86420;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const glyphs = [];
    // The layers share a tilted grid. Distant type stays small; closer
    // type drifts farther and leaves a slightly broader halo.
    const spacingScale = Math.max(1, Math.sqrt(width * height / 1300000));
    for (let layer = 0; layer < 4; layer++) {
      const grid = (18 + layer * 6) * spacingScale;
      const cols = Math.ceil((width + 90) / grid);
      const rows = Math.ceil((height + 90) / grid);
      const offX = random() * .8, offY = random() * .8;
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          if (random() > .20 - layer * .024) continue;
          const sx = (col + offX + (random() - .5) * .32) * grid - 45;
          const sy = (row + offY + (random() - .5) * .32) * grid - 45;
          const phase = random(), ink = random();
          glyphs.push({
            x: sx, y: sy, layer, phase,
            size: (8.3 + layer * 3.5 + 2.6 * random()) * Math.sqrt(spacingScale),
            shade: Math.floor(random() * palette.length),
            char: Math.floor(random() * alphabet.length),
            step: 3 + Math.floor(random() * 7), rate: .42 + random() * .94,
            brightness: .29 + ink * ink * .71
          });
        }
      }
    }
    return glyphs;
  }

  window.createFilmGlyphPreview = function createFilmGlyphPreview(host) {
    const canvas = document.createElement('canvas');
    canvas.className = 'fa-glyph-preview';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    host.prepend(canvas);
    const ctx = canvas.getContext('2d', {alpha:true});
    const atlas = ctx ? glyphAtlas() : null;
    if (!ctx || !atlas) return {setVisible() {}, dispose() {canvas.remove();}};

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = {x:0, y:0, inside:false};
    const control = new AbortController();
    const passive = {passive:true, signal:control.signal};
    const rings = [];
    const bounds = host.closest('.film-archive') || host.parentElement || host;
    let width = 0, height = 0, scale = 1, glyphs = [];
    let frame = 0, last = 0, time = 0, running = true, disposed = false;
    const active = () => running && !disposed && !document.hidden && width > 0 && height > 0;

    function paint() {
      ctx.setTransform(scale,0,0,scale,0,0);
      ctx.clearRect(0,0,width,height);
      ctx.globalCompositeOperation = 'lighter';
      const still = reduced.matches;
      const elapsed = still ? 1 : time;
      const reveal = still ? 2 : .27 + elapsed * 1.7;
      const cx = width / 2, cy = height / 2;
      const drift = Math.sin(elapsed * .18);
      const sway = Math.sin(elapsed * .11 + .4);
      while (rings.length && elapsed - rings[0].at > 1.25) rings.shift();
      for (const glyph of glyphs) {
        const {layer, phase} = glyph;
        const period = height + 90;
        const yy = ((glyph.y + 45 + elapsed * (2.7 + layer * 2.7)) % period) - 45;
        const y = yy + (yy - cy) * .018 * sway;
        const perspective = .87 + .29 * y / height;
        const x = cx + (glyph.x - cx) * perspective + (3 + layer * 4) * drift + (y / height - .5) * layer * 9 * sway;
        if (x < -18 || x > width+18 || y < -18 || y > height+18) continue;
        const nx = Math.abs(x - cx) / cx, ny = Math.abs(y - cy) / cy;
        const radial = Math.sqrt(nx * nx * .59 + ny * ny * .41);
        const appear = clamp((reveal - radial - phase * .11) * 4 + .12);
        if (appear <= 0) continue;
        const feather = .19 + .81 * clamp((1.13 - nx) * 2.2) * clamp((1.1 - ny) * 2.7);
        const pulse = .68 + .32 * Math.sin(phase * tau + elapsed * (.64 + phase * .5));
        const dx = pointer.x - x, dy = pointer.y - y;
        const hover = !still && pointer.inside ? clamp(1 - (dx * dx + dy * dy) / 13225) : 0;
        let energy = hover * hover * .36;
        for (const ring of rings) {
          const age = elapsed - ring.at;
          const offset = Math.hypot(x - ring.x,y - ring.y) - age * 174;
          energy += clamp(1-Math.abs(offset)/28) * clamp(1-age/1.25) * .88;
        }
        const alpha = clamp((glyph.brightness * pulse + energy) * feather * appear);
        if (alpha < .014) continue;
        const variation = Math.floor(elapsed * glyph.rate + phase * 7 + hover * 2);
        const id = (glyph.char + variation * glyph.step) % alphabet.length;
        const size = glyph.size * perspective * (tile / 25);
        ctx.globalAlpha = alpha;
        ctx.drawImage(atlas,id*tile,glyph.shade*tile,tile,tile,x-size/2,y-size/2,size,size);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function tick(now) {
      frame = 0;
      if (!active() || reduced.matches) return;
      const delta = last ? now - last : 0;
      if (!last || delta >= 1000 / (host.dataset.playing==='true' ? 15 : 28)) {
        if (last) time += Math.min(delta / 1000, .10);
        last = now;
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame); frame = 0; last = 0;
      if (!active()) return;
      paint();
      if (!reduced.matches) frame = requestAnimationFrame(tick);
    }
    function resize() {
      const w = host.clientWidth, h = host.clientHeight;
      if (w === width && h === height) return;
      width = w; height = h;
      if (w > 0 && h > 0) {
        scale = Math.min(window.devicePixelRatio || 1, 1.65, Math.sqrt(1600000 / (w*h)));
        canvas.width = Math.max(1,Math.round(w*scale));
        canvas.height = Math.max(1,Math.round(h*scale));
        glyphs = seedLayers(w, h);
      }
      sync();
    }
    function locate(event) {
      const rect = host.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.inside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= rect.width && pointer.y <= rect.height;
    }
    bounds.addEventListener('pointermove',event=>{
      if (active() && !reduced.matches && event.pointerType !== 'touch') locate(event);
    },passive);
    bounds.addEventListener('pointerleave',()=>{pointer.inside=false;},passive);
    bounds.addEventListener('pointerdown',event=>{
      if (!active() || reduced.matches || event.button !== 0 ||
          event.target.closest?.('button,a,input,select,textarea,label,video,[role="button"]')) return;
      locate(event);
      if (pointer.inside) {
        if (rings.length === 4) rings.shift();
        rings.push({x:pointer.x, y:pointer.y, at:time});
      }
      if (event.pointerType === 'touch') pointer.inside = false;
    },passive);
    document.addEventListener('visibilitychange',sync,{signal:control.signal});
    reduced.addEventListener('change',()=>{rings.length=0;sync();},{signal:control.signal});
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    return {
      setVisible(value) {
        if (running === Boolean(value) || disposed) return;
        running = Boolean(value);
        pointer.inside=false; rings.length=0;
        sync();
      },
      dispose() {
        disposed=true; cancelAnimationFrame(frame); observer.disconnect();
        control.abort(); canvas.remove();
      }
    };
  };
})();
