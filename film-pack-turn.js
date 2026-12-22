/* Each wrapper keeps its own orientation when the visitor moves between films. */
window.createFilmPackTurn = function createFilmPackTurn(card, film, index) {
  const sleeve = card.querySelector('.fs-sleeve');
  const preview = document.createElement('span');
  preview.className = 'fp-preview-solid';
  preview.setAttribute('aria-hidden', 'true');
  const reverse = new Image();
  reverse.alt = '';
  reverse.draggable = false;
  reverse.className = 'fp-reverse';
  const reverseURL = sleeve.querySelector('.fp-body').src.replace('-body.webp', '-reverse.webp').split('?')[0];
  const left = document.createElement('i'), right = document.createElement('i');
  left.className = 'fp-side fp-side-left'; right.className = 'fp-side fp-side-right';
  sleeve.before(preview);
  preview.append(sleeve, reverse, left, right);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let model = null, modelRequested = false;
  let yaw = 0, pitch = 0, lightX = 0, lightY = 0, base = 0, frame = 0, hovering = false;
  let currentFace = '', tearing = false;
  let targetX=0, targetY=0, hoverTime=0;

  function draw(y, p, lx, ly) {
    yaw = y; pitch = p; lightX = lx; lightY = ly;
    const radians = y * Math.PI / 180;
    const facing = Math.cos(radians);
    if (facing < .55 && !card.classList.contains('fp-model-ready') && !reverse.hasAttribute('src')) reverse.src = reverseURL;
    const face = facing > .38 ? 'front' : facing < -.38 ? 'back' : 'edge';
    const canTear = facing > .966;
    if (card.dataset.seam !== String(canTear)) card.dataset.seam = String(canTear);
    card.style.setProperty('--fp-shadow-width', String(.29 + .71 * Math.abs(facing)));
    preview.style.transform = 'perspective(1100px) rotateX('+p+'deg) rotateY('+y+'deg)';
    model?.setPose(y, p, lx, ly);
    if (currentFace !== face) {
      currentFace = face;
      card.dataset.face = face;
    }
  }
  function stop() {
    cancelAnimationFrame(frame); frame = 0;
  }
  function easeTo(y, p, x, l, duration, complete) {
    stop();
    if (reduced.matches || !duration ||
        (Math.abs(y-yaw)<.05 && Math.abs(p-pitch)<.05 && Math.abs(x-lightX)+Math.abs(l-lightY)<.02)) {
      draw(y,p,x,l); complete?.(); return;
    }
    const a=yaw, b=pitch, c=lightX, d=lightY, start=performance.now();
    function tick(now) {
      const t = Math.min(1,(now-start)/duration), k = 1-Math.pow(1-t,3);
      draw(a+(y-a)*k, b+(p-b)*k, c+(x-c)*k, d+(l-d)*k);
      if (t<1) frame=requestAnimationFrame(tick);
      else {frame=0; complete?.();}
    }
    frame=requestAnimationFrame(tick);
  }
  function followLight(now) {
    frame=0;
    if(!hovering) return;
    const dt=hoverTime?Math.max(0,now-hoverTime):16;
    hoverTime=now;
    const k=1-Math.exp(-dt/43);
    const y=base+targetX*12,p=-targetY*5;
    if(Math.abs(y-yaw)+Math.abs(p-pitch)<.025){
      draw(y,p,targetX,targetY);hoverTime=0;return;
    }
    draw(yaw+(y-yaw)*k,pitch+(p-pitch)*k,lightX+(targetX-lightX)*k,lightY+(targetY-lightY)*k);
    frame=requestAnimationFrame(followLight);
  }
  function hover(x,y) {
    if (tearing || reduced.matches) return;
    if(!hovering){stop();hoverTime=0;hovering=true;}
    targetX=x;targetY=y;
    if(!frame)frame=requestAnimationFrame(followLight);
  }
  function leave() {
    if (!hovering || tearing) return;
    hovering=false;
    easeTo(base,0,0,0,170);
  }
  function grab() {
    stop(); hovering=false; base=yaw;
    return base;
  }
  function drag(y,p) {
    base=y;
    draw(y,p,0,0);
  }
  function release() {
    easeTo(base,0,0,0,170);
  }
  function faceFront(complete) {
    hovering=false;
    base=Math.round(yaw/360)*360;
    easeTo(base,0,0,0,Math.min(400,110+Math.abs(base-yaw)*1.5),complete);
  }
  function tear(on) {
    stop(); hovering=false; tearing=on;
    if (on) {base=Math.round(yaw/360)*360; draw(base,0,0,0);}
    model?.setHidden(on);
  }
  function enableModel() {
    if (modelRequested) return;
    modelRequested=true;
    model=window.createFilmPack3D?.(card,film,index);
    if (!model) {reverse.src=reverseURL;return;}
    model.setPose(yaw,pitch,lightX,lightY);
    if (tearing) model.setHidden(true);
  }
  function arrive(angle) {
    if (reduced.matches || tearing) return;
    draw(angle,-7,-.45,-.2);
    easeTo(0,0,0,0,700);
  }
  draw(0,0,0,0);
  return {
    enableModel, arrive, hover, leave, grab, drag, release, faceFront, tear,
    dispose(){stop();model?.dispose();}
  };
};
