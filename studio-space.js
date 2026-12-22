/* Off-axis camera shared by the modeled room, the alpine relief and the DOM overlays. */
(() => {
  'use strict';
  const clamp = (a, min, max) => Math.max(min, Math.min(max, a));

  function project(u, v, proximity, pose) {
    const z = 12.8 - 7.1 * proximity;
    const parallax = 1 / 40 - 1 / z;
    const size = pose.scale * z / (z - pose.dolly);
    return [
      .5 + size * (u - .5 + pose.shiftX * parallax),
      .5 + size * (v - .5 + pose.shiftY * parallax)
    ];
  }

  window.enableDeskSpace = async function enableDeskSpace(image, canvas, frame, markers) {
    const gl = canvas.getContext('webgl2', {alpha:false, antialias:true, powerPreference:'low-power'});
    const weatherButton = document.querySelector('#weather');
    if (!gl) {
      canvas.dataset.scene='still';
      return window.enableDeskDepth(image,canvas,frame,markers);
    }
    const stage=frame.closest('.viewfinder');
    const dialog=document.querySelector('#detail');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const fine=matchMedia('(hover:hover) and (pointer:fine)');
    const events=new AbortController();
    const listen=(node,type,handler)=>node.addEventListener(type,handler,{passive:true,signal:events.signal});
    const readWeather=()=>{try{return localStorage.getItem('ff-weather');}catch{return null;}};
    let preference=readWeather();
    const windy=()=>preference==='on' || (preference!=='off' && !reduced.matches);
    const intro=()=>window.StudioIntro?.active || document.documentElement.classList.contains('intro-candidate');
    let exterior=null, room=null, generation=0, disposed=false, inView=true, lost=false;
    let raf=0, previous=0, next=0, time=0, entryTime=0, wakeEntry=true, lastPose=null;
    let lookX=0, lookY=0, targetX=0, targetY=0, pointerActive=false;
    let width=frame.clientWidth, height=frame.clientHeight;
    let budget=1, slow=0, headroom=0, lastPlate=image.src;
    const maxEdge=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),gl.getParameter(gl.MAX_TEXTURE_SIZE));

    function updateHints() {
      const spatial=Boolean(room && !lost && !reduced.matches);
      document.querySelector('.desktop-hint').textContent=spatial?'轻移鼠标看窗景 · 点击桌上物件':'点击物件，探索工作室';
      document.querySelector('.touch-hint').textContent=spatial?'横滑看窗景 · 点击桌上物件':'滑动探索 · 点击物件';
    }
    function updateWeather() {
      if (!weatherButton) return;
      const ready=Boolean(exterior && room && !lost);
      weatherButton.disabled=!ready;
      weatherButton.setAttribute('aria-pressed',String(ready && windy()));
      weatherButton.title=ready ? (windy() ? '暂停窗外的云、风与山雾' : '开启窗外的云、风与山雾') : '立体窗景正在载入';
    }
    function projectObjects(pose) {
      if (lastPose && ['shiftX','shiftY','dolly','scale'].every(k=>Math.abs(lastPose[k]-pose[k])<.000035)) return;
      lastPose=pose;
      const projection={scale:pose.scale,offset:[0,0],shiftX:pose.shiftX,shiftY:pose.shiftY,dolly:pose.dolly,
        project:(u,v,depth)=>project(u,v,depth,pose)};
      for(const [button,item] of markers){
        const [x,y]=projection.project(item.x,item.y,item.depth);
        button.style.left=x*100+'%';button.style.top=y*100+'%';
      }
      window.studioProjection=projection;
      window.dispatchEvent(new CustomEvent('studio:projectionchange',{detail:projection}));
    }
    function resetView() {
      lastPose=null;
      projectObjects({shiftX:0,shiftY:0,dolly:0,scale:1});
    }
    const canDraw=()=>Boolean(exterior && room && !disposed && !lost && inView && !document.hidden && !dialog.open && !intro());
    function queue() {if (!raf && canDraw()) raf=requestAnimationFrame(draw);}
    function pause() {cancelAnimationFrame(raf);raf=0;previous=next=0;}
    function sync() {pause();queue();}
    function draw(now) {
      raf=0;
      if (!canDraw() || !width || !height) return;
      if (next && now<next-.7) {queue();return;}
      const gap=previous ? (now-previous)/1000 : 1/60;
      const dt=Math.min(.09,gap);
      previous=now;
      const weather=windy(), moving=!reduced.matches;
      if (weather) time+=dt;
      if (wakeEntry) {entryTime+=dt;wakeEntry=entryTime<1.6;}
      const ease=1-Math.exp(-dt*7.8);
      lookX+=(targetX-lookX)*ease; lookY+=(targetY-lookY)*ease;
      const settling=Math.abs(targetX-lookX)+Math.abs(targetY-lookY)>.001;
      const entry=clamp(entryTime/1.6,0,1);
      const ramp=entry*entry*(3-2*entry);
      // A short settling move after the poster and a much smaller resting drift.
      const rest=moving && weather && !pointerActive ? .10 : 0;
      const ex=moving ? lookX+rest*Math.sin(time*.31)-.32*Math.sin(entry*Math.PI) : 0;
      const ey=moving ? lookY+rest*.5*Math.sin(time*.39) : 0;
      const pose={shiftX:.28*ex*ramp,shiftY:.12*ey*ramp,
        dolly:moving ? (.030+.019*Math.abs(ex))*ramp : 0,
        scale:moving ? 1+.014*ramp : 1,elapsed:time,weather:weather?1:0,
        lampOn:!image.src.includes('studio-day')};

      // Use actual buffer area (including cropped phones) as the baseline.
      // Recover in smaller steps after sustained headroom, never on tab wake.
      const native=Math.min(devicePixelRatio||1,2,maxEdge/Math.max(width,height),
        image.naturalWidth/width,image.naturalHeight/height);
      if (gap<.25 && !wakeEntry) {
        slow=gap>.052 ? slow+1 : Math.max(0,slow-1);
        headroom=gap<.038 ? headroom+1 : 0;
        if(slow>=10){budget=Math.max(.56,budget*.86);slow=headroom=0;}
        if(headroom>=210){budget=Math.min(1,budget+.075);headroom=0;}
      }
      const ratio=Math.min(native,Math.max(.8,native*budget));
      const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
      if (canvas.width!==w || canvas.height!==h) {canvas.width=w;canvas.height=h;}
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,w,h);
      gl.disable(gl.SCISSOR_TEST);gl.colorMask(true,true,true,true);gl.depthMask(true);
      gl.clearColor(.10,.15,.18,1);gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      // On portrait displays only a small section is visible. Keep the full
      // projection for picking, skip fragment work beyond the swipe margin.
      const strip=frame.visibleStrip;
      if(strip && (strip.left>width*.64 || strip.left+strip.width<width*.47))pose.live=false;
      if(strip && strip.width<width*.85){
        const a=Math.max(0,Math.floor((strip.left-64)*w/width));
        const b=Math.min(w,Math.ceil((strip.left+strip.width+64)*w/width));
        gl.enable(gl.SCISSOR_TEST);gl.scissor(a,0,b-a,h);
      }
      room.draw(pose);
      exterior.draw(pose);
      gl.disable(gl.SCISSOR_TEST);
      projectObjects(pose);
      canvas.classList.add('ready');
      const interval=settling && moving ? 1000/60 : 1000/30;
      next=next && now-next<interval ? next+interval : now+interval;
      if (weather || (moving && (settling || wakeEntry))) queue();
      else previous=next=0;
    }

    // A touch pan explores the room even when its composition fits the viewport.
    listen(stage,'studio:strip',queue);
    listen(stage,'studio:deskpan',e=>{
      if(reduced.matches || intro() || dialog.open) return;
      pointerActive=true;targetX=clamp(e.detail.x,-1,1);
      targetY=clamp(e.detail.y||0,-1,1);queue();
    });
    listen(stage,'pointermove',e=>{
      if(reduced.matches || !fine.matches || e.pointerType==='touch' || intro() || dialog.open || e.buttons) return;
      const rect=stage.getBoundingClientRect();
      targetX=clamp(2*(e.clientX-rect.left)/rect.width-1,-1,1);
      targetY=clamp(2*(e.clientY-rect.top)/rect.height-1,-1,1);
      pointerActive=true;queue();
    });
    listen(stage,'pointerleave',e=>{
      if(e.pointerType==='touch') return;
      pointerActive=false;targetX=targetY=0;queue();
    });
    listen(reduced,'change',()=>{
      lookX=lookY=targetX=targetY=0;pointerActive=false;updateWeather();updateHints();sync();
    });
    listen(document,'visibilitychange',sync);
    listen(window,'pageshow',sync);
    listen(window,'studio:introchange',e=>{
      pause();lookX=lookY=targetX=targetY=0;pointerActive=false;
      canvas.classList.remove('ready');resetView();
      if(!e.detail.active){entryTime=0;wakeEntry=true;queue();}
    });
    listen(window,'storage',e=>{if(e.key===null || e.key==='ff-weather'){preference=readWeather();updateWeather();sync();}});
    if(weatherButton)listen(weatherButton,'click',()=>{
      preference=windy()?'off':'on';try{localStorage.setItem('ff-weather',preference);}catch{}
      updateWeather();sync();
    });
    listen(image,'load',()=>{
      if(room && !lost && image.naturalWidth && image.src!==lastPlate){
        room.setPlate(image).then(queue).catch(()=>{});lastPlate=image.src;
      }
      queue();
    });
    const resize=new ResizeObserver(()=>{
      width=frame.clientWidth;height=frame.clientHeight;queue();
    }); resize.observe(frame);
    const visibility=new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;sync();});
    visibility.observe(stage);
    const modal=new MutationObserver(sync);modal.observe(dialog,{attributes:true,attributeFilter:['open']});
    function releasePasses(){room?.dispose();exterior?.dispose();room=exterior=null;}
    function dispose(){
      disposed=true;generation++;pause();events.abort();resize.disconnect();visibility.disconnect();modal.disconnect();
      releasePasses();canvas.classList.remove('ready');resetView();updateHints();
    }

    async function build(){
      const revision=++generation;
      const depth=new Image();depth.src='assets/studio-depth.png?v=51';
      let built=[];
      try {
        let source=image.src;
        const interiorJob=window.createDeskGeometry(gl,image,depth,()=>{
          if(disposed || lost || revision!==generation)throw new Error('Scene closed');
          source=image.src;
        });
        built=await Promise.allSettled([window.createAlpineWindow(gl),interiorJob]);
        if(disposed || lost || revision!==generation || built.some(r=>r.status==='rejected')){
          for(const r of built)if(r.status==='fulfilled')r.value.dispose();
          if(disposed || lost || revision!==generation)return;
          throw built.find(r=>r.status==='rejected').reason;
        }
        [exterior,room]=built.map(r=>r.value);
        lastPlate=source;
        if(source!==image.src && image.complete && image.naturalWidth){
          room.setPlate(image).then(queue).catch(()=>{});lastPlate=image.src;
        }
        canvas.dataset.scene='spatial';
        updateHints();updateWeather();sync();
      } catch(err) {
        if(disposed || lost || revision!==generation)return;
        dispose();
        canvas.dataset.scene='relief';
        await window.enableDeskDepth(image,canvas,frame,markers,{weatherPreference:preference,elapsed:time});
      }
    }
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();lost=true;generation++;pause();canvas.classList.remove('ready');resetView();updateWeather();
      releasePasses();updateHints();
    },{signal:events.signal});
    listen(canvas,'webglcontextrestored',()=>{lost=false;build().catch(()=>{});});
    canvas.dataset.scene='loading';updateWeather();await build();
    return dispose;
  };
})();
