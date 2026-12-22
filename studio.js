(() => {
  const items=window.studioItems;
  const dialog=document.querySelector('#detail');
  const content=document.querySelector('#detail-body');
  const stage=document.querySelector('#viewfinder');
  const frame=document.querySelector('#composition');
  const camera=document.querySelector('#camera-move');
  const hotspots=document.querySelector('#hotspots');
  const markerMap=new Map();
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let active='',cleanup=null,opener=null,transition=0,soundEnabled=false,ambience,speaker;
  function getSetting(key){try{return localStorage.getItem(key)}catch{return null}}
  function saveSetting(key,value){try{localStorage.setItem(key,value)}catch{/* Session controls still work. */}}
  const setLabelState = show => {
    hotspots.classList.toggle('quiet',!show);
    document.querySelector('#labels').setAttribute('aria-pressed',String(show));
  };
  setLabelState(getSetting('ff-labels')!=='hide');
  document.querySelector('#labels').onclick=()=>{
    const show=hotspots.classList.contains('quiet');setLabelState(show);saveSetting('ff-labels',show?'show':'hide');
  };
  const audioButton=document.querySelector('#audio');
  function syncAudioState(state){
    if(state)soundEnabled=state.playing;
    const blocked=state?.status==='blocked'||ambience?.status==='blocked';
    audioButton.setAttribute('aria-pressed',String(soundEnabled));
    audioButton.setAttribute('aria-label',soundEnabled?'关闭背景音乐':'开启背景音乐');
    audioButton.querySelector('span').textContent=soundEnabled?'声音开':'声音关';
    audioButton.title=blocked?'点击开启背景音乐':soundEnabled?'关闭 Lil Tjay · Scared 2 Be Lonely':'开启 Lil Tjay · Scared 2 Be Lonely';
    if(state?.status==='error')audioButton.title='音乐暂时无法载入，点击重试';
    if(speaker){
      speaker.setAttribute('aria-pressed',String(soundEnabled));
      speaker.setAttribute('aria-label','蓝牙音箱，'+(soundEnabled?'关闭':'播放')+'背景音乐');
      speaker.title=soundEnabled?'关闭背景音乐':'播放 Lil Tjay · Scared 2 Be Lonely';
      speaker.querySelector('.speaker-label').textContent=soundEnabled?'音乐 · 开':'背景音乐';
    }
    window.dispatchEvent(new CustomEvent('studio-audio-change',{detail:{enabled:soundEnabled}}));
  }
  ambience=window.createStudioAmbience(syncAudioState);
  const introActive=()=>Boolean(window.StudioIntro?.active || document.documentElement.classList.contains('intro-candidate'));
  function updateAmbienceActivity(){
    ambience?.setActive(!document.hidden && !introActive() && (!active || active==='orbit'));
  }
  function toggleAudio(){
    const enable=!ambience.wanted || ['blocked','error'].includes(ambience.status);
    saveSetting('ff-audio',enable?'on':'off');
    return ambience.setEnabled(enable);
  }
  audioButton.onclick=toggleAudio;
  document.addEventListener('visibilitychange',updateAmbienceActivity);
  window.addEventListener('studio:introchange',event=>{
    if(event.detail.active){
      ++lightRequest;lamp.disabled=false;
      sceneShift=0;constrainSceneShift();
      camera.classList.remove('focus-object');
      if(daytime){artwork.src='assets/studio.webp?v=51';daytime=false;describeLight()}
    }
    updateAmbienceActivity();
  });
  function unlockBackgroundMusic(event){
    if(event.target.closest?.('#audio,.speaker-hit,.orbit-picker'))return;
    if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
    if(ambience.wanted&&ambience.status==='blocked')ambience.start();
  }
  document.addEventListener('click',unlockBackgroundMusic,{capture:true});
  document.addEventListener('keydown',unlockBackgroundMusic,{capture:true});
  if(window.studioSpeaker){
    const hit=window.studioSpeaker;
    speaker=document.createElement('button');speaker.type='button';speaker.className='speaker-hit';
    Object.assign(speaker.style,{left:hit.x*100+'%',top:hit.y*100+'%',width:hit.w*100+'%',height:hit.h*100+'%'});
    speaker.innerHTML='<span class="speaker-toggle"><i aria-hidden="true"><b></b><b></b><b></b></i><span class="speaker-label">背景音乐</span></span>';
    speaker.onclick=toggleAudio;hotspots.append(speaker);markerMap.set(speaker,hit);
    syncAudioState();
  };
  for(const item of items){
    const button=document.createElement('button');
    button.type='button';button.className='hotspot';button.dataset.entry=item.id;
    button.setAttribute('aria-label',item.object+'，打开'+item.title);
    Object.assign(button.style,{left:item.x*100+'%',top:item.y*100+'%',width:item.w*100+'%',height:item.h*100+'%'});
    button.innerHTML='<span class="hotspot-label"><i class="pin" aria-hidden="true"></i><span class="label-text"></span></span>';
    button.querySelector('.label-text').textContent=item.title;
    button.querySelector('.hotspot-label').style.top=(item.labelY||50)+'%';
    hotspots.append(button);markerMap.set(button,item);
    if(item.z)button.style.zIndex=item.z;
  }
  for(const hit of window.studioExtraHits||[]){
    const button=document.createElement('button');
    button.type='button';button.className='aux-hit';button.dataset.entry=hit.id;
    button.setAttribute('aria-label',hit.name);button.title=hit.name;
    Object.assign(button.style,{left:hit.x*100+'%',top:hit.y*100+'%',width:hit.w*100+'%',height:hit.h*100+'%'});
    hotspots.prepend(button);markerMap.set(button,hit);
  }
  const lamp=document.createElement('button');
  lamp.type='button';lamp.className='lamp-hit';lamp.setAttribute('aria-pressed','false');
  if(window.studioLamp){
    const hit=window.studioLamp;
    Object.assign(lamp.style,{left:hit.x*100+'%',top:hit.y*100+'%',width:hit.w*100+'%',height:hit.h*100+'%',transform:'translate(-50%,-50%)'});
    markerMap.set(lamp,hit);
  }
  lamp.innerHTML='<span class="lamp-toggle"><i aria-hidden="true">◐</i><span>关闭台灯</span></span>';
  const artwork=document.querySelector('#studio-art');
  let daytime=false,lightRequest=0;
  function describeLight(){
    const action=daytime?'打开台灯':'关闭台灯';
    lamp.querySelector('.lamp-toggle span').textContent=action;
    lamp.setAttribute('aria-label','台灯，'+action);lamp.title=action;lamp.setAttribute('aria-pressed',String(daytime));
  }
  describeLight();hotspots.append(lamp);
  lamp.onclick=async()=>{
    const request=++lightRequest;
    lamp.disabled=true;
    const next=new Image();next.src=daytime?'assets/studio.webp?v=51':'assets/studio-day.webp?v=51';
    try{
      await next.decode();
      if(request!==lightRequest || introActive())return;
      artwork.src=next.src;daytime=!daytime;describeLight();
    }catch{
      if(request===lightRequest)lamp.title='此光线暂时无法载入，点击重试';
    }finally{if(request===lightRequest)lamp.disabled=false}
  };
  function populateIndex(container){
    for(const item of items){
      const link=document.createElement('a');
      link.className='index-entry';link.href='#'+item.id;link.dataset.entry=item.id;
      const img=new Image();img.loading='lazy';img.alt='';img.src='assets/objects/'+item.id+'.webp';
      const label=document.createElement('span'), name=document.createElement('strong'), object=document.createElement('small');
      name.textContent=item.title;object.textContent=item.object;label.append(name,object);
      const arrow=document.createElement('i');arrow.textContent='↗';arrow.setAttribute('aria-hidden','true');
      link.append(img,label,arrow);container.append(link);
    }
  }
  populateIndex(document.querySelector('.mobile-index'));
  const quickNav=document.querySelector('.mobile-index');
  let quickTap=null;
  quickNav.addEventListener('touchstart',event=>{
    const touch=event.touches[0];
    quickTap=event.touches.length===1?{x:touch.clientX,y:touch.clientY}:null;
  },{passive:true});
  quickNav.addEventListener('touchend',event=>{
    const touch=event.changedTouches[0],entry=event.target.closest('[data-entry]');
    if(quickTap && entry && Math.hypot(touch.clientX-quickTap.x,touch.clientY-quickTap.y)<8){
      event.preventDefault();open(entry.dataset.entry,entry);
    }
    quickTap=null;
  },{passive:false});
  quickNav.addEventListener('touchcancel',()=>{quickTap=null},{passive:true});
  let sceneShift=0,touchLook=0,pan=null,ignoreClickUntil=0;
  function constrainSceneShift(){
    const limit=Math.max(0,(frame.offsetWidth-stage.clientWidth)/2);
    sceneShift=Math.max(-limit,Math.min(limit,sceneShift));
    frame.style.setProperty('--scene-shift-x',sceneShift+'px');
    frame.visibleStrip={left:limit-sceneShift,width:stage.clientWidth};
    stage.dispatchEvent(new Event('studio:strip'));
  }
  const sizeFrame=()=>{
    const visible=stage.getBoundingClientRect();
    const aspect=window.studioCamera?.aspect||16/9;
    frame.style.aspectRatio=String(aspect);
    frame.style.width=Math.ceil(Math.max(visible.width,visible.height*aspect))+'px';
    const height=frame.offsetHeight;
    const verticalCrop=Math.max(0,(height-visible.height)/2);
    const lastObject=Math.max(...items.map(item=>item.y+(item.labelY/100-.5)*item.h));
    const bottomLimit=visible.height-86+verticalCrop-lastObject*height;
    frame.style.setProperty('--scene-shift-y',Math.max(-verticalCrop,Math.min(0,bottomLimit))+'px');
    constrainSceneShift();
  };
  new ResizeObserver(sizeFrame).observe(stage);sizeFrame();
  stage.addEventListener('pointerdown',event=>{
    if(event.button!==0||!event.isPrimary||
        (event.pointerType!=='touch' && frame.offsetWidth<=stage.clientWidth+5))return;
    pan={id:event.pointerId,x:event.clientX,shift:sceneShift,look:touchLook,dragged:false};
  });
  stage.addEventListener('pointermove',event=>{
    if(!pan||event.pointerId!==pan.id)return;
    const distance=event.clientX-pan.x;
    if(Math.abs(distance)>7){pan.dragged=true;stage.setPointerCapture(event.pointerId)}
    if(pan.dragged){
      sceneShift=pan.shift+distance;constrainSceneShift();
      const range=(frame.offsetWidth-stage.clientWidth)/2;
      touchLook=range>5 ? -sceneShift/range :
        Math.max(-1,Math.min(1,pan.look-distance/(stage.clientWidth*.48)));
      stage.dispatchEvent(new CustomEvent('studio:deskpan',{detail:{x:touchLook}}));
    }
  });
  stage.addEventListener('pointerup',event=>{
    if(pan?.id!==event.pointerId)return;
    if(pan.dragged)ignoreClickUntil=performance.now()+350;
    pan=null;
  });
  stage.addEventListener('pointercancel',()=>{pan=null});
  stage.addEventListener('click',event=>{
    if(performance.now()<ignoreClickUntil){event.preventDefault();event.stopPropagation()}
  },true);
  hotspots.addEventListener('focusin',event=>{
    if(!event.target.matches(':focus-visible'))return;
    const item=markerMap.get(event.target);
    if(!item)return;
    const point=(stage.clientWidth-frame.offsetWidth)/2+item.x*frame.offsetWidth+sceneShift;
    if(point<45)sceneShift+=45-point;
    if(point>stage.clientWidth-45)sceneShift-=point-(stage.clientWidth-45);
    constrainSceneShift();
  });
  function releaseContent(){
    if(typeof cleanup==='function')cleanup();cleanup=null;
    content.replaceChildren();content.scrollTop=0;
  }
  const isInteractiveWork = id => ['tidelight','ocean','valley'].includes(id);
  function renderPanel(kind, title){
    releaseContent();
    document.querySelector('#detail-title').textContent=title;
    document.querySelector('#return').firstChild.nodeValue=
      kind==='notes' && history.state?.returnToFilm ? '返回影片 ' : '返回工作台 ';
    content.dataset.view=kind;
    const pending=window.prepareExhibit(kind);
    if(pending){
      const message=document.createElement('div');
      message.className='exhibit-status';
      message.setAttribute('role','status');
      message.textContent=kind==='notes'?'正在翻开创作手记…':'正在打开影像档案…';
      content.append(message);
      const mount=()=>{
        if(!message.isConnected || active!==kind)return;
        try { cleanup=window.mountGallery(kind,content); }
        catch { content.replaceChildren(message); failure(); }
      };
      function failure(){
        if(!message.isConnected || active!==kind)return;
        const retry=document.createElement('button');
        retry.type='button';retry.textContent='重新加载';
        retry.onclick=()=>renderPanel(kind,title);
        message.replaceChildren('暂时无法打开'+title+'。',retry);
      }
      pending.then(mount,failure);
    }else if(kind==='index'){
      const list=document.createElement('nav');list.setAttribute('aria-label','作品目录');list.className='catalog';
      populateIndex(list);content.append(list);
    }else if(kind==='orbit'){
      cleanup=window.mountOrbit(content,kind=>kind==='speaker'?toggleAudio():open(kind,opener));
    }else if(isInteractiveWork(kind)){
      cleanup=window.mountGame(content,kind);
    }else{
      cleanup=window.mountGallery(kind,content);
    }
    if(!dialog.open)dialog.showModal();
    document.body.style.overflow='hidden';
    document.querySelector('#return').focus({preventScroll:true});
  }
  function navigate(){
    const route=location.hash.slice(1);
    const kind=route.startsWith('notes/')?'notes':route==='game'?'tidelight':route;
    const item=items.find(v=>v.id===(isInteractiveWork(kind)?'game':kind));
    const valid=item || kind==='index' || (kind==='orbit' && window.mountOrbit);
    clearTimeout(transition);
    if(!valid){
      // Retired album bookmarks lead back to the desk without a second history entry.
      if(route==='travel' && location.protocol!=='file:')history.replaceState(null,'',location.pathname+location.search);
      startDesk();
      const restore=!!active;
      active='';updateAmbienceActivity();if(dialog.open)dialog.close();releaseContent();document.body.style.overflow='';
      camera.classList.remove('focus-object');
      if(restore)opener?.focus({preventScroll:true});return;
    }
    // A small still is enough behind a directly linked modal. Initialize the
    // room only once the visitor actually returns to the desk.
    const framed=['notes','contact','index'].includes(kind);
    if(!deskStarted && framed)camera.classList.add('is-loading-plate');
    const wasOpen=dialog.open;
    active=kind;
    updateAmbienceActivity();
    if(item){
      camera.style.setProperty('--focus-x',item.x*100+'%');camera.style.setProperty('--focus-y',item.y*100+'%');
    }
    const zoom=Boolean(item) && !motion.matches;
    camera.classList.toggle('focus-object',zoom);
    const title=item?.title || (kind==='index'?'作品目录':'环视工作台');
    // These galleries provide their own first paint on entry.
    if(zoom && deskStarted && !wasOpen && framed){
      transition=setTimeout(()=>renderPanel(kind,title),330);
    }else renderPanel(kind,title);
  }
  function open(kind,source){
    if(!active)opener=source;
    const state={deskEntry:true};
    if(!active)history.pushState(state,'','#'+kind);
    else history.replaceState(history.state,'','#'+kind);
    navigate();
  }
  function close(){
    if(active==='notes' && history.state?.returnToFilm) {history.back();return;}
    if(active==='films' && Number.isInteger(history.state?.studioFilm)){
      if(history.state.deskEntry)history.go(-2);
      else{
        window.addEventListener('popstate',()=>{
          history.replaceState(null,'',location.pathname+location.search);navigate();
        },{once:true});
        history.back();
      }
      return;
    }
    if(history.state?.deskEntry)history.back();
    else {history.replaceState(null,'',location.pathname+location.search);navigate()}
  }
  document.addEventListener('click',e=>{
    const journal=e.target.closest('a[data-journal]');
    if(journal && !e.defaultPrevented && !(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)){
      e.preventDefault();
      history.pushState({returnToFilm:journal.dataset.journal},'',journal.hash);
      navigate();
      return;
    }
    const entry=e.target.closest('[data-entry]');
    if(!entry || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
    e.preventDefault();open(entry.dataset.entry,entry);
  });
  document.querySelector('#show-index').onclick=e=>open('index',e.currentTarget);
  const orbitButton=document.querySelector('#orbit-launch');
  if(window.mountOrbit){
    orbitButton.hidden=false;orbitButton.onclick=e=>open('orbit',e.currentTarget);
  }
  document.querySelector('#return').onclick=close;
  dialog.addEventListener('cancel',e=>{if(e.target===dialog){e.preventDefault();close()}});
  dialog.addEventListener('click',e=>{if(e.target===dialog && !(e.clientX>=dialog.getBoundingClientRect().left && e.clientX<=dialog.getBoundingClientRect().right && e.clientY>=dialog.getBoundingClientRect().top && e.clientY<=dialog.getBoundingClientRect().bottom)) close()});
  addEventListener('hashchange',navigate);
  // Do not upload file:// textures to WebGL; the static render remains available offline.
  let deskStarted=false;
  function startDesk(){
    if(deskStarted)return;
    deskStarted=true;
    camera.classList.add('is-loading-plate');
    artwork.addEventListener('load',()=>camera.classList.remove('is-loading-plate'),{once:true});
    artwork.src=artwork.dataset.src;
    if(location.protocol!=='file:'){
      window.enableDeskSpace(artwork,document.querySelector('#space'),frame,markerMap).catch(()=>{
        const weather=document.querySelector('#weather');
        weather.disabled=true;weather.setAttribute('aria-pressed','false');
        weather.title='风景动态暂不可用，请刷新重试';
      });
    }else{
      const weather=document.querySelector('#weather');
      weather.disabled=true;weather.setAttribute('aria-pressed','false');
      weather.title='请使用项目中的“打开工作室”启动动态预览';
    }
  }
  navigate();
  updateAmbienceActivity();
  ambience.setEnabled(getSetting('ff-audio')!=='off');
  window.studioReady=true;
  window.dispatchEvent(new Event('studio:ready'));
})();
