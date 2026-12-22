(() => {
  // Orbit values follow the exported Blender camera (metres, glTF Y-up).
  if(location.protocol==='file:')return;
  const camera=window.studioCamera||{theta:1.77,phi:70.38,radius:7.89,target:'0m 1.94m 0.12m',fov:31.42};
  let library;
  const direct='assets/studio.glb?v=51';
  let cached;
  async function modelURL(signal) {
    if(cached)return cached;
    if(!window.DecompressionStream)return direct;
    try {
      const reply=await fetch(direct.replace('.glb?', '.glb.gz?'),{signal});
      if(!reply.ok)throw new Error('Compressed model unavailable');
      let blob=await reply.blob();
      const first=new Uint8Array(await blob.slice(0,2).arrayBuffer());
      if(first[0]===31 && first[1]===139){
        blob=await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
      }
      if(signal.aborted)throw signal.reason;
      if(await blob.slice(0,4).text()!=='glTF')throw new Error('Invalid model');
      // One document-owned URL also keeps model-viewer's own cache effective.
      return cached??=URL.createObjectURL(blob.slice(0,blob.size,'model/gltf-binary'));
    }catch(e){
      if(signal.aborted)throw e;
      return direct;
    }
  }
  window.mountOrbit=function mountOrbit(container,onSelect){
    let viewer,closed=false;
    const lifetime=new AbortController();
    function powerClock(){
      const material=viewer.model?.materials.find(item=>item.name==='Studio LED');
      if(!material || !window.StudioClock?.drawLED || !viewer.createCanvasTexture)return;
      const texture=viewer.createCanvasTexture();
      const canvas=texture.source.element;
      canvas.width=864;canvas.height=200;
      const ctx=canvas.getContext('2d');
      material.emissiveTexture.setTexture(texture);
      material.setEmissiveFactor([1.7,1.7,1.7]);
      const refresh=()=>{
        window.StudioClock.drawLED(ctx);
        texture.source.update();
      };
      window.StudioClock.refresh();refresh();
      window.addEventListener('studio:clock',refresh,{signal:lifetime.signal});
    }
    const section=document.createElement('section');section.className='orbit-shell';
    const area=document.createElement('div');area.className='orbit-port';
    const message=document.createElement('p');message.setAttribute('role','status');message.textContent='正在打开工作台模型…';
    const instructions=document.createElement('p');instructions.textContent='拖动环视，点击物件浏览作品。音箱可开关背景音乐。';instructions.setAttribute('role','status');
    const audioStatus=event=>{instructions.textContent=event.detail.enabled?'音乐已开启。再次点击音箱可关闭。':'音乐已关闭。拖动环视，点击物件浏览作品。'};
    window.addEventListener('studio-audio-change',audioStatus);
    const reset=document.createElement('button');reset.type='button';reset.className='reset-orbit';reset.textContent='复位视角';reset.hidden=true;
    const picker=document.createElement('select');picker.className='orbit-picker';picker.setAttribute('aria-label','选择工作台上的物件');picker.add(new Option('选择物件…',''));
    for(const item of window.studioItems)picker.add(new Option(item.object+' · '+item.title,item.id));
    if(window.studioSpeaker)picker.add(new Option('蓝牙音箱 · 背景音乐','speaker'));
    picker.onchange=()=>{if(picker.value)onSelect(picker.value);picker.value=''};
    const controls=document.createElement('div');controls.className='orbit-controls';controls.append(instructions,picker,reset);
    area.append(message);section.append(area,controls);container.append(section);
    function failure(){
      message.hidden=false;message.textContent='此设备暂时无法显示实时模型。返回工作台即可继续浏览所有作品。';reset.hidden=true;
    }
    function reframe(){
      if(!viewer)return;
      viewer.cameraTarget=camera.target;
      viewer.cameraOrbit=camera.theta+'deg '+camera.phi+'deg '+camera.radius+'m';
      viewer.fieldOfView=camera.fov+'deg';
    }
    async function start(){
      try{
        library??=import('./assets/viewer/model-viewer.min.js').catch(e=>{library=null;throw e});
        const [,src]=await Promise.all([library,modelURL(lifetime.signal)]);
        if(closed)return;
        viewer=document.createElement('model-viewer');
        viewer.className='orbit-stage';viewer.alt='可以拖动旋转的影视与旅行工作台三维模型';
        const attributes={'camera-controls':'','disable-pan':'','disable-tap':'','interaction-prompt':'none','camera-target':camera.target,
          'camera-orbit':camera.theta+'deg '+camera.phi+'deg '+camera.radius+'m',
          'min-camera-orbit':(camera.theta-12)+'deg '+(camera.phi-8)+'deg '+(camera.radius*.85)+'m',
          'max-camera-orbit':(camera.theta+12)+'deg '+(camera.phi+7)+'deg '+camera.radius+'m',
          // This viewer detects Radiance by a literal .hdr URL suffix.
          'field-of-view':camera.fov+'deg','min-field-of-view':(camera.fov*.86)+'deg','max-field-of-view':camera.fov+'deg','environment-image':'assets/studio-rig.hdr','shadow-intensity':'0',
          'exposure':'.87','touch-action':'none','loading':'eager',src};
        Object.entries(attributes).forEach(([key,value])=>viewer.setAttribute(key,value));
        viewer.addEventListener('load',()=>{
          if(closed)return;
          message.hidden=true;reset.hidden=false;
          powerClock();
          const screen=viewer.model?.materials.find(m=>m.name==='Baked light / display');
          if (screen && viewer.createTexture) {
            viewer.createTexture('assets/gallery/display-four.webp').then(texture=>{
              if(!closed) screen.pbrMetallicRoughness.baseColorTexture.setTexture(texture);
            }).catch(()=>{});
          }
        },{once:true});
        viewer.addEventListener('error',()=>{
          if(closed)return;
          if(viewer.getAttribute('src')!==direct){
            viewer.setAttribute('src',direct);
          }else failure();
        });
        let down=null;
        function pick(event){
          const hit=viewer.surfaceFromPoint(event.clientX,event.clientY);
          return hit && window.studioMeshRoutes?.[hit.trim().split(/\s+/)[0]];
        }
        viewer.addEventListener('pointerdown',event=>{down={x:event.clientX,y:event.clientY,id:event.pointerId}},true);
        viewer.addEventListener('pointercancel',()=>{down=null});
        viewer.addEventListener('pointerup',event=>{
          const tap=down?.id===event.pointerId && Math.hypot(event.clientX-down.x,event.clientY-down.y)<6;
          down=null;
          if(tap && event.button===0 && viewer.loaded){
            const destination=pick(event);if(destination)onSelect(destination);
          }
        },true);
        reset.onclick=reframe;
        area.prepend(viewer);
      }catch{if(!closed)failure()}
    }
    start();
    return ()=>{closed=true;lifetime.abort();window.removeEventListener('studio-audio-change',audioStatus);viewer?.remove();section.remove()};
  };
})();
