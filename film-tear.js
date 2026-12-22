/* Soft-package opening. The loose strip is textured with the same crimp as the sealed pack. */
(() => {
  const clamp = x => Math.max(0, Math.min(1, x));
  const smooth = x => { const t=clamp(x); return t*t*(3-2*t); };
  const mix = (a,b,t) => a+(b-a)*t;
  const point = (x,y) => ({x,y});
  const unit = 1000;
  const leftLip = 43, rightLip = 957;

  // Keep the fracture fixed to the film, even while the mouth is flexing.
  function tooth(x) {
    return 1.9*Math.sin(x*.36)+1.1*Math.sin(x*1.43)+1.2*Math.sin(x*.087);
  }

  window.createPackTear = function createPackTear(card) {
    const sleeve=card.querySelector('.fs-sleeve');
    const seal=card.querySelector('img.fp-seal');
    const canvas=document.createElement('canvas');
    canvas.className='ft-overlay';canvas.setAttribute('aria-hidden','true');
    const ctx=canvas.getContext('2d');
    const poster=new Image();poster.decoding='async';
    if(sleeve?.dataset.poster)poster.src=sleeve.dataset.poster;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let progress=0, lift=0, flight=0, animation=0, width=0, packHeight=1500, bandHeight=150, scale=1;
    let busy=false, disposed=false, active=false, headroom=155, dragFrame=0;
    const samples=56;
    const sections=Array.from({length:samples+1},()=>({}));
    function size() {
      width=Math.max(1,card.clientWidth);
      packHeight=unit*(card.clientHeight/width);
      bandHeight=seal?.offsetHeight ? unit*seal.offsetHeight/width : packHeight*.1;
      const stage=card.closest('.fa-stage');
      if(stage) headroom=Math.max(0,Math.min(155,(card.getBoundingClientRect().top-stage.getBoundingClientRect().top-10)*unit/width));
      const dpr=Math.min(devicePixelRatio||1,2);
      canvas.width=Math.round(width*1.68*dpr);
      canvas.height=Math.round(card.clientHeight*.72*dpr);
      scale=width*dpr/unit;
    }
    function startOverlay(){
      if(active||!ctx||!seal)return;
      active=true;size();card.append(canvas);card.classList.add('ft-tearing');
    }
    function mouth() {
      const seamY=packHeight*.091;
      const end=mix(leftLip,rightLip,progress), span=end-leftLip;
      if(span<2)return;
      const bow=(5+progress*24+lift*33)*Math.sin(Math.min(1,progress*1.7)*Math.PI/2);
      const edge=(x,front)=>{
        const t=clamp((x-leftLip)/span), bulge=Math.pow(Math.max(0,Math.sin(t*Math.PI)),.73);
        return seamY+tooth(x)+(front ? bulge*(4+lift*6) : -bulge*bow);
      };
      const n=Math.max(4,Math.ceil(span/6));
      const trace=(front,reverse)=>{
        for(let i=0;i<=n;i++){
          const x=leftLip+span*(reverse?1-i/n:i/n);
          ctx.lineTo(x,edge(x,front));
        }
      };
      // The back gusset opens under tension. The front rim stays close to the attached artwork.
      ctx.save();
      ctx.beginPath();trace(false,false);trace(true,true);ctx.closePath();
      const dark=ctx.createLinearGradient(0,seamY-bow,0,seamY+10);
      dark.addColorStop(0,'#a8a395');dark.addColorStop(.09,'#5b5d58');
      dark.addColorStop(.24,'#202522');dark.addColorStop(.69,'#080b0d');dark.addColorStop(1,'#201f1c');
      ctx.fillStyle=dark;ctx.fill();
      ctx.beginPath();trace(false,false);ctx.strokeStyle='#c0baab';ctx.lineWidth=1.9;ctx.stroke();
      if(lift>0){
        // Clip behind the front lip, allowing the ticket to emerge above the back of the pouch.
        ctx.save();
        ctx.beginPath();ctx.moveTo(leftLip,-packHeight);ctx.lineTo(rightLip,-packHeight);
        trace(true,true);ctx.closePath();ctx.clip();
        const cardW=716, x=148, h=385, y=seamY+14-lift*204;
        ctx.translate(x+cardW*.5,y);ctx.rotate(-.026*lift);ctx.translate(-cardW*.5,0);
        ctx.shadowBlur=8;ctx.shadowColor='#0009';ctx.shadowOffsetY=4;
        ctx.fillStyle='#ded4ba';ctx.fillRect(0,0,cardW,h);ctx.shadowBlur=0;ctx.shadowOffsetY=0;
        ctx.fillStyle='#f3e8cf';ctx.fillRect(0,0,cardW,3);
        ctx.strokeStyle='#9e997e';ctx.lineWidth=1.5;ctx.strokeRect(10,9,cardW-20,h-20);
        const imageY=61;
        if(poster.complete && poster.naturalWidth){
          const iw=poster.naturalWidth, ih=poster.naturalHeight, ihCrop=Math.min(ih,iw*.37);
          ctx.drawImage(poster,0,(ih-ihCrop)/2,iw,ihCrop,20,imageY,cardW-40,(cardW-40)*ihCrop/iw);
        }
        ctx.fillStyle='#343a34';ctx.textBaseline='middle';ctx.textAlign='left';
        ctx.font='600 25px Georgia, "Songti SC", SimSun, serif';
        ctx.fillText(sleeve?.dataset.title||'',22,33,420);
        ctx.font='14px Consolas, monospace';ctx.textAlign='right';ctx.fillText('FILM ARCHIVE',cardW-24,33);
        ctx.restore();
      }
      ctx.beginPath();trace(true,false);ctx.strokeStyle='#584d40';ctx.lineWidth=5;ctx.stroke();
      ctx.beginPath();trace(true,false);ctx.strokeStyle='#dad2bf';ctx.lineWidth=2.3;ctx.stroke();
      ctx.restore();
    }

    function ribbon() {
      if(flight>=1||!seal?.complete||!seal.naturalWidth)return;
      const p=progress;
      const hinge=mix(leftLip,rightLip,p)/unit;
      const cutHeight=bandHeight;
      // Integrate material length outward from the moving fracture. Each detached
      // section bends out of the screen first, then rolls over to its silver underside.
      let previousU=1, center=point(unit,cutHeight*.5);
      for(let i=samples;i>=0;i--){
        const u=i/samples, mid=(u+previousU)/2;
        const loose=Math.max(0,hinge-mid), tension=smooth(loose/.165)*smooth(p/.09);
        const curl=tension*(.68+.31*Math.sin(loose*5+.3));
        const turn=tension*(.82+1.30*Math.sin(loose*2.5));
        const dx=unit*(previousU-u);
        center=point(center.x-dx*Math.cos(turn)*(1-.31*curl),center.y-dx*Math.sin(turn)*(.58-.10*tension));
        const twist=tension*(.72+.39*Math.sin(loose*6));
        const height=cutHeight*Math.cos(twist);
        const nx=-Math.sin(turn)*height*.84, ny=Math.cos(turn)*height;
        const section=sections[i];
        section.x=center.x-nx/2;section.y=center.y-ny/2;
        section.nx=nx;section.ny=ny;section.shine=curl;section.fold=turn>Math.PI/2;
        previousU=u;
      }
      // In short viewports the hand pulls across the mouth rather than up
      // behind the header. Keep the corrugated tip in view until release.
      let vertical=1;
      for(const a of sections){
        const rise=cutHeight*.5-a.y-a.ny*.5;
        if(rise>0)vertical=Math.min(vertical,(headroom+cutHeight*.5-Math.abs(a.ny)*.5)/rise);
      }
      for(const a of sections){
        const recovered=(cutHeight*.5-a.y-a.ny*.5)*(1-vertical);
        a.y+=recovered;
        a.x+=recovered*1.1;
      }
      // After separation the tip keeps its momentum and the whole seal leaves the mouth.
      ctx.save();
      ctx.translate(flight*165,-flight*150);ctx.globalAlpha=1-smooth((flight-.20)/.80);
      if(flight>0){ctx.translate(unit*.71,0);ctx.rotate(flight*.23);ctx.translate(-unit*.71,0);}
      // The part ahead of the tear is straight. Preserve its original
      // unbroken crimp in one draw, splitting only the flexing section.
      const cut=Math.ceil(hinge*samples), flat=cut/samples;
      if(cut<samples) {
        ctx.drawImage(seal,flat*seal.naturalWidth,0,(1-flat)*seal.naturalWidth,seal.naturalHeight,
          flat*unit,0,(1-flat)*unit,cutHeight);
      }
      for(let i=cut-1;i>=0;i--){
        const a=sections[i], b=sections[i+1];
        const sy=seal.naturalHeight, sw=seal.naturalWidth/samples;
        const ax=b.x-a.x, ay=b.y-a.y, bx=ax+b.nx-a.nx, by=ay+b.ny-a.ny;
        // Two triangles meet at exactly the same crease. A single affine
        // strip leaves wedge-shaped cracks wherever the rim changes direction.
        for(let lower=0;lower<2;lower++){
          ctx.save();
          if(lower)ctx.transform(bx,by,b.nx,b.ny,a.x+a.nx-b.nx,a.y+a.ny-b.ny);
          else ctx.transform(ax,ay,a.nx,a.ny,a.x,a.y);
          ctx.beginPath();
          if(lower){ctx.moveTo(-.055,1.01);ctx.lineTo(1.055,-.01);ctx.lineTo(1.055,1.01);}
          else{ctx.moveTo(-.055,-.01);ctx.lineTo(1.055,-.01);ctx.lineTo(-.055,1.01);}
          ctx.closePath();ctx.clip();
          ctx.drawImage(seal,i*sw,0,sw,sy,-.055,0,1.11,1);
          if(a.shine>.12 && i/samples>.065 && i/samples<.932){
            ctx.fillStyle=a.fold?'rgba(196,210,223,.38)':'rgba(252,239,201,'+(a.shine*.18)+')';
            ctx.fillRect(-.055,.28,1.11,.48);
            ctx.fillStyle='rgba(250,246,229,'+(a.shine*.35)+')';
            ctx.fillRect(-.055,.72,1.11,.044);
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }
    function render(){
      if(!active||disposed)return;
      if(card.clientWidth!==width)size();
      ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.setTransform(scale,0,0,scale,unit*.22*scale,packHeight*.38*scale);
      mouth();ribbon();
    }
    const renderOnLoad=()=>{if(active)render();};
    seal?.addEventListener('load',renderOnLoad);
    poster.addEventListener('load',renderOnLoad);

    function set(value) {
      if(disposed||busy)return;
      progress=clamp(Number(value)||0);lift=0;flight=0;
      if(progress<=0){reset();return;}
      startOverlay();
      if(!dragFrame) dragFrame=requestAnimationFrame(()=>{dragFrame=0;render();});
    }
    function finish(onComplete) {
      if(disposed||busy)return;
      cancelAnimationFrame(dragFrame);dragFrame=0;
      busy=true;
      startOverlay();
      const from=progress, duration=reduced.matches?0:Math.max(110,570*(1-from));
      const reveal=reduced.matches?140:620, total=duration+reveal;
      const start=performance.now();
      function animate(now){
        if(disposed||!busy)return;
        const t=now-start;
        progress=duration ? mix(from,1,smooth(t/duration)) : 1;
        const opened=clamp((t-duration)/reveal);
        flight=smooth(opened/.68);
        lift=smooth((opened-.06)/.73);
        render();
        if(t<total){animation=requestAnimationFrame(animate);return;}
        animation=0;
        onComplete?.();
      }
      animation=requestAnimationFrame(animate);
    }
    function reset(){
      cancelAnimationFrame(animation);animation=0;busy=false;active=false;progress=0;lift=0;flight=0;
      cancelAnimationFrame(dragFrame);dragFrame=0;
      card.classList.remove('ft-tearing');canvas.remove();
    }
    function dispose(){
      if(disposed)return;
      reset();disposed=true;
      seal?.removeEventListener('load',renderOnLoad);
      poster.removeEventListener('load',renderOnLoad);
    }
    return {set,finish,reset,dispose};
  };
})();
