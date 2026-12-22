/* Bind the valley's locations, shared inventory and mail route to the scene. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const events = new AbortController();
  const on = (node, name, fn) => node.addEventListener(name, fn, {signal:events.signal});
  const panel = el('place-panel');
  const heading = el('place-heading');
  const copy = el('place-copy');
  const extra = el('place-extra');
  const actions = el('place-actions');
  const notice = el('valley-notice');
  const loading = el('scene-loading');
  const streetViews=document.querySelector('[aria-label="湖畔街区近景"]');
  const isStreet=id=>id==='square'||id==='dairy'||id==='atelier';
  const placeNames = {home:'全景', dock:'湖畔码头', ferryman:'摆渡人', garden:'山间菜圃', post:'山谷邮站', tower:'湖港灯塔', falls:'瀑布吊桥', square:'湖畔集市', dairy:'奶酪坊',atelier:'地图工坊'};
  const lampNames = ['溪桥','林口','山顶'];
  let place = 'home', reading = null, scene, building, game, state, disposed = false, noticeTimer;
  let audio = null, breeze = null, volume = null, windFilter = null, windLevel = null, soundOn = false;
  const weatherMenu = el('harbor-weather');
  const climates = {sunny:'晴朗', sunset:'夕照', rain:'阵雨', afterrain:'雨后',snow:'大雪'};
  const seasons={spring:'春',summer:'夏',autumn:'秋',winter:'冬'};
  function stored(key){try{return localStorage.getItem('ff-valley-'+key);}catch{return null;}}
  function save(key,value){try{localStorage.setItem('ff-valley-'+key,value);}catch{}}
  let season=stored('season'),weather=stored('weather'),hour=stored('hour');
  if(!Object.hasOwn(seasons,season))season='winter';
  if(!Object.hasOwn(climates,weather))weather='sunny';
  if(hour===null || !/^([0-9]|1[0-9]|2[0-3])$/.test(hour))hour='local';
  const hourSelect=el('valley-hour'),duskOption=new Option('当季日落','dusk');
  duskOption.disabled=true;hourSelect.add(duskOption);
  const pad=n=>String(n).padStart(2,'0');
  for(let h=0;h<24;h++)hourSelect.add(new Option(pad(h)+':00',String(h)));
  const sunHours={spring:[6,19.4],summer:[5.3,21.1],autumn:[6.9,18.1],winter:[7.8,16.75]};
  function observedHour(){
    if(weather==='sunset')return sunHours[season][1]-.15;
    if(hour!=='local')return Number(hour);
    const now=new Date();return now.getHours()+now.getMinutes()/60;
  }
  function updateClock(){
    const mins=Math.round(observedHour()*60)%1440,stamp=pad(Math.floor(mins/60))+':'+pad(mins%60);
    const clock=el('valley-clock');clock.dateTime=stamp;clock.textContent=stamp;
    if(el('valley').dataset.render==='panorama')setPanorama();
  }

  function syncWeatherSound() {
    if (!windFilter) return;
    const rain = weather === 'rain', time = audio.currentTime;
    windFilter.frequency.setTargetAtTime(rain ? 4400 : 1050, time, .4);
    windLevel.gain.setTargetAtTime(rain ? 2.4 : .9, time, .55);
  }
  function displayWeather(immediate = false) {
    el('weather-current').textContent = seasons[season]+' · '+climates[weather];
    weatherMenu.querySelector('input[name="weather"][value="' + weather + '"]').checked = true;
    weatherMenu.querySelector('input[name="season"][value="' + season + '"]').checked = true;
    duskOption.hidden=weather!=='sunset';hourSelect.value=weather==='sunset'?'dusk':hour;
    if (scene) scene.setWeather(weather, {immediate});
    updateClock();
    syncWeatherSound();
  }
  function panoramaFor(view) {
    const h=observedHour(),[rise,set]=sunHours[season];
    const phase=h<rise-1||h>set+1?'night':Math.min(Math.abs(h-rise),Math.abs(h-set))<1.4?'dusk':'day';
    if(view==='postcard' && !(season==='winter'&&phase==='night'))view='home';
    return 'assets/valley-seasons/'+season+'-'+phase+'-'+view+'.webp?v=26';
  }
  function setPanorama() {
    const view=place==='falls'||place==='ferryman'||isStreet(place)?place:'home';
    const root=el('valley');root.dataset.stillWeather=weather;
    root.style.background='center / cover url("'+panoramaFor(view)+'")';
  }
  on(weatherMenu, 'change', e => {
    const input=e.target;
    if(input.name==='season'&&Object.hasOwn(seasons,input.value)){
      season=input.value;save('season',season);scene?.setSeason(season);
    }else if(input===hourSelect && input.value!=='dusk'){
      hour=input.value;save('hour',hour);
      if(weather==='sunset'){weather='sunny';save('weather',weather);}
      scene?.setHour(hour==='local'?null:Number(hour));
    }else if(input.name==='weather'&&Object.hasOwn(climates,input.value)){
      weather=input.value;save('weather',weather);
    }else return;
    displayWeather();
  });
  on(document, 'pointerdown', e => { if (!weatherMenu.contains(e.target)) weatherMenu.open = false; });
  on(document, 'focusin', e => { if (!weatherMenu.contains(e.target)) weatherMenu.open = false; });
  let lastSceneState = '';
  const playTones = notes => {
    if (!soundOn || audio?.state !== 'running') return;
    for (const [index, hz] of notes.entries()) {
      const time = audio.currentTime + .02 + index * .22;
      const bell = audio.createOscillator(), level = audio.createGain();
      bell.type = 'sine'; bell.frequency.value = hz;
      level.gain.setValueAtTime(.0001,time);
      level.gain.exponentialRampToValueAtTime(.074,time+.018);
      level.gain.exponentialRampToValueAtTime(.0001,time+1.15);
      bell.connect(level).connect(volume);
      bell.onended = () => {bell.disconnect(); level.disconnect();};
      bell.start(time); bell.stop(time+1.2);
    }
  };
  async function enableSound(){
    if (!audio) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw Error('audio');
      audio = new Audio(); volume = audio.createGain(); volume.gain.value = .55;
      volume.connect(audio.destination);
      const waves = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
      const samples = waves.getChannelData(0);
      let air = 0;
      for(let i=0;i<samples.length;i++) {
        air=.985*air+.015*(Math.random()*2-1);
        samples[i]=air*(.27+.1*Math.cos(2*Math.PI*i/samples.length));
      }
      windFilter=audio.createBiquadFilter(); windFilter.type='lowpass';
      windLevel=audio.createGain(); syncWeatherSound();
      breeze=audio.createBufferSource(); breeze.buffer=waves; breeze.loop=true;
      breeze.connect(windFilter).connect(windLevel).connect(volume); breeze.start();
    }
    await audio.resume();
  }
  function showNotice(message) {
    clearTimeout(noticeTimer); notice.textContent=message;
    noticeTimer=setTimeout(()=>{notice.textContent='';},4500);
  }
  on(el('valley-sound'),'click',async () => {
    const control=el('valley-sound');
    control.disabled=true;
    try {
      if(soundOn) {soundOn=false; await audio?.suspend();}
      else {await enableSound(); if(disposed) return; soundOn=true; playTones([392,587]);}
      control.setAttribute('aria-pressed',String(soundOn));
      control.querySelector('span').textContent=soundOn?'关闭声音':'开启声音';
    } catch {showNotice('声音暂时无法开启，可以继续探索山谷。');}
    finally {control.disabled=false;}
  });
  on(document,'visibilitychange',()=>{
    if(!audio || !soundOn)return;
    (document.hidden?audio.suspend():audio.resume()).catch(()=>{});
  });
  function modelState() {
    if(!scene || !state)return;
    const model={garden:state.plots.map(p=>p.stage==='ripe'?'ready':p.stage==='empty'?'empty':'sprout'),
      progress:state.plots.map(p=>Math.round(p.progress*100)/100), beacons:state.deliveredCount,
      cast:state.fishing.status==='biting'?'bite':state.fishing.status==='waiting'?'waiting':'idle'};
    const signature=JSON.stringify(model);
    if(signature!==lastSceneState){scene.setState(model);lastSceneState=signature;}
  }
  function button(id,label,action,disabled=false,detail='') {return {id,label,action,disabled,detail};}
  // Reconcile the controls in place: a countdown must never steal keyboard focus.
  function showButtons(container,items) {
    const keep=new Set(items.map(x=>x.id));
    for(const element of [...container.children]) if(!keep.has(element.dataset.control)) element.remove();
    for(const [index,item] of items.entries()){
      let element=[...container.children].find(node=>node.dataset.control===item.id);
      if(!element) {
        element=document.createElement('button');element.type='button';element.dataset.control=item.id;
        element.append(document.createElement('strong'),document.createElement('small'));
      }
      if(container.children[index]!==element) container.insertBefore(element,container.children[index]||null);
      const [label,detail]=element.children;
      if(label.textContent!==item.label)label.textContent=item.label;
      if(detail.textContent!==item.detail)detail.textContent=item.detail;
      detail.hidden=!item.detail; element.disabled=item.disabled; element.onclick=item.action;
    }
  }
  function refresh(view) {
    state=view;modelState();
    const {inventory,plots,fishing,letters,nextLetter,deliveredCount}=view;
    el('inventory').textContent='鱼 '+inventory.fishTotal+' 尾 · 萝卜 '+inventory.vegetables+' 篮 · 种子 '+inventory.seeds+' 包'+(view.storageAvailable?'':' · 本次访问有效');
    if(place==='home' || place==='falls' || place==='ferryman' || isStreet(place))return;
    let title=placeNames[place], text='', main=[], more=[];
    extra.dataset.kind=place;
    if(place==='dock'){
      const biting=fishing.status==='biting';
      if(biting)text='浮漂沉下去了。点浮漂或按「收竿」！';
      else if(fishing.status==='waiting')text='鱼线落在栈桥外。留意浮漂下沉的那一刻。';
      else if(fishing.status==='missed')text='浮漂又立起来了。鱼已游远，可以再抛一竿。';
      else text=view.lastCatch?'上次收竿钓到了一尾'+view.lastCatch+'。':'栈桥外是溪流汇入湖泊的地方。在这里抛一竿，等鱼咬钩。';
      main=[biting?button('reel','收竿',()=>game.reel()):button('cast',fishing.canCast?'抛竿':'等鱼咬钩',()=>game.cast(),!fishing.canCast)];
      if(inventory.fishTotal) main.push(button('to-post','去邮站',()=>visit('post')));
      main.push(button('watch-ferryman','看摆渡人',()=>visit('ferryman')));
    } else if(place==='garden'){
      text='点一块土地或下方菜畦播种。白萝卜约一分钟成熟，可以先去湖边钓鱼。';
      const stages={seed:'刚播下',sprout:'已出芽',growing:'叶片舒展'};
      more=plots.map(p=>button('plot-'+p.index,'菜畦 '+['一','二','三'][p.index],()=>p.canHarvest?game.harvest(p.index):game.plant(p.index),
          !p.canPlant&&!p.canHarvest,p.canPlant?'播种':p.canHarvest?'收获白萝卜':p.stage==='empty'?'种子已用完':stages[p.stage]+' · '+Math.ceil(p.remainingMs/1000)+'秒'));
    } else if(place==='post'){
      const reply=reading === null?null:letters[reading]?.reply;
      if(reply){
        const letter=letters[reading];title=letter.sender+'的回信';text=reply;
        main.push(button('save-card','保存回信明信片',async()=>{
          try{await window.saveValleyLetter(letter,panoramaFor('postcard'));showNotice('明信片已生成，可以在下载中查看。');}
          catch{showNotice('明信片暂时无法导出，回信仍保存在邮站。');}
        }),button('see-light','去看路灯',()=>visit('tower')));
        more.push(button('inbox','回到信箱',()=>{reading=null;refresh(game.snapshot());}));
      }else if(nextLetter){
        title=nextLetter.title;text=nextLetter.sender+' 来信\n'+nextLetter.body;
        main.push(button('deliver','寄出鱼蔬',()=>game.deliver(),!nextLetter.canDeliver,
          '鱼 '+Math.min(inventory.fishTotal,nextLetter.needs.fish)+' / '+nextLetter.needs.fish+'　萝卜 '+Math.min(inventory.vegetables,nextLetter.needs.vegetables)+' / '+nextLetter.needs.vegetables));
        if(!nextLetter.canDeliver) {
          const stop=inventory.vegetables<nextLetter.needs.vegetables && plots.some(p=>p.canPlant||p.canHarvest)?'garden':'dock';
          main.push(button('get-supplies','去'+placeNames[stop],()=>visit(stop)));
        }
      } else {title='山谷的回信';text='三段山路都亮了。抽屉里收着桥边、林口和山顶寄回的信。';main.push(button('see-light','登塔看灯',()=>visit('tower')));}
      if(!reply)more=letters.filter(l=>l.delivered).map(l=>button('reply-'+l.index,'读回信 · '+lampNames[l.index],()=>readReply(l.index)));
    } else if(place==='tower'){
      title='湖港灯塔';
      text=deliveredCount===0?'从塔下抬头，能看见山路通向瀑布。去邮站读第一封信，替溪桥点起第一盏灯。':
        lampNames.slice(0,deliveredCount).join('、')+'的邮路灯已亮。'+(view.completed?'最后一封信已经送达。':'还有人等着山下的回音。');
      main.push(button('mail',view.completed?'翻看回信':'去读来信',()=>visit('post')));
      if(deliveredCount) more=letters.filter(l=>l.delivered).map(l=>button('lit-'+l.index,lampNames[l.index]+'的灯',()=>{visit('post');readReply(l.index);}));
    }
    if(heading.textContent!==title)heading.textContent=title;
    if(copy.textContent!==text)copy.textContent=text;
    showButtons(actions,main);showButtons(extra,more);
  }
  function readReply(index){
    reading=index;refresh(game.snapshot());
    heading.focus({preventScroll:true});
  }
  function visit(id){
    const target=id.startsWith('garden-')?'garden':id;
    if(!Object.hasOwn(placeNames,target))return;
    const previous=place;place=target;reading=null;
    const onStreet=isStreet(target);
    streetViews.hidden=!onStreet;
    el('boat-view').hidden=target!=='ferryman';
    panel.hidden=target==='home' || target==='falls' || target==='ferryman' || onStreet;
    const navPlace=onStreet?'square':target==='ferryman'?'dock':target;
    document.querySelectorAll('[data-place]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.place===navPlace)));
    streetViews.querySelectorAll('button').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.streetView===target)));
    scene?.focus(target,scene.preparingGPU);
    if(el('valley').dataset.render==='panorama')setPanorama();
    refresh(game.snapshot());
    if(!panel.hidden)heading.focus({preventScroll:true});
    else if(target==='ferryman')el('back-to-dock').focus({preventScroll:true});
    else if(target==='home' && previous!=='home')document.querySelector('[data-place="'+(isStreet(previous)?'square':previous)+'"]')?.focus({preventScroll:true});
  }
  function handleEvent(event){
    if(disposed)return;
    if(event.type==='delivered'){
      if(place==='post')readReply(event.light);
      playTones([392,494,587].slice(0,event.light+1));
    } else if(event.type==='bite')playTones([698]);
    else if(event.type==='caught'){
      scene?.catchEffect?.play(event.fish.id);
      playTones([494,622]);
    }
    showNotice(event.message);
  }
  function pickObject(id) {
    if (place === 'dock' && id === 'dock') {
      const fishing = game.snapshot().fishing;
      if (fishing.canReel) game.reel();
      else if (fishing.canCast) game.cast();
      return;
    }
    if (place === 'garden' && /^garden-[0-2]$/.test(id)) {
      const index = Number(id.slice(-1));
      const plot = game.snapshot().plots[index];
      if (plot.canPlant) game.plant(index);
      else if (plot.canHarvest) game.harvest(index);
      else showNotice('这块菜畦还需 '+Math.ceil(plot.remainingMs/1000)+' 秒成熟。');
      return;
    }
    visit(id);
  }
  game=new ValleyGame({onChange:refresh,onEvent:handleEvent});
  refresh(game.snapshot());if(state.notice)showNotice(state.notice);
  on(document,'click',e=>{const node=e.target.closest('[data-place]');if(node)visit(node.dataset.place);});
  on(streetViews,'click',e=>{const node=e.target.closest('[data-street-view]');if(node)visit(node.dataset.streetView);});
  on(el('close-place'),'click',()=>visit('home'));
  const embedded=window.parent!==window;
  el('leave-valley').hidden=embedded;
  const leave=()=>{if(embedded)window.parent.postMessage({type:'valley:exit'},location.origin);else location.href='./';};
  on(el('leave-valley'),'click',leave);
  on(document,'keydown',e=>{
    if(e.key!=='Escape')return;
    e.preventDefault();
    if(weatherMenu.open){weatherMenu.open=false;weatherMenu.querySelector('summary').focus();}
    else if(place==='ferryman')visit('dock');
    else if(place!=='home')visit('home');
    else leave();
  });
  function dispose(){
    if(disposed)return;
    disposed=true;events.abort();clearTimeout(noticeTimer);clearInterval(clockTimer);game.dispose();
    building?.dispose();scene?.dispose();
    if(breeze){try{breeze.stop();}catch{}breeze.disconnect();}
    if(audio)audio.close().catch(()=>{});
  }
  window.ValleyApp={dispose};
  on(el('back-to-dock'),'click',()=>visit('dock'));
  const clockTimer=setInterval(()=>{if(!document.hidden)updateClock();},10000);
  on(document,'visibilitychange',()=>{if(!document.hidden)updateClock();});
  on(window,'pagehide',e=>{if(!e.persisted)dispose();});
  function showLiveScene(){
    if(disposed)return;
    const root=el('valley');
    delete root.dataset.render;delete root.dataset.stillWeather;
    root.style.background='';loading.hidden=true;
  }
  function connectSkiff(){
    if(!scene.skiff)return;
    const button=el('skiff-playback'),key='ff-valley-skiff-playback';
    let enabled=false;
    try {enabled=localStorage.getItem(key)==='play';} catch {}
    const sync=()=>{
      button.hidden=!scene.reduced.matches;
      button.setAttribute('aria-pressed',String(enabled));
      button.textContent=enabled?'暂停划船':'播放划船';
      scene.setBoatPlayback(enabled&&scene.reduced.matches);
    };
    on(button,'click',()=>{
      enabled=!enabled;
      try {localStorage.setItem(key,enabled?'play':'pause');}catch{}
      sync();
    });
    on(scene.reduced,'change',sync);sync();
  }
  async function startLandscape(){
    if(disposed)return;
    try {
      building=new ValleyScene(el('valley-scene'),{onPick:pickObject,onFirstFrame:showLiveScene,
        cooperative:true,signal:events.signal});
      await building.ready;
      if(disposed)return;
      scene=building;building=null;
      scene.preparingGPU=true;
      scene.setSeason(season);scene.setHour(hour==='local'?null:Number(hour));
      scene.focus(place,true);modelState();displayWeather(true);connectSkiff();
      await window.prepareHarborPrograms?.(scene,events.signal);
      if(disposed)return;
      scene.preparingGPU=false;scene._queue();
    } catch(error){
      if(disposed)return;
      console.warn('Valley landscape:',error);
      building?.dispose();scene?.dispose();building=null;scene=null;
      el('valley').dataset.render='panorama';setPanorama();
      loading.textContent='当前设备使用山谷全景图，可从下方选择地点。';loading.dataset.error='true';
      setTimeout(()=>{loading.hidden=true;},5500);
    }
  }
  displayWeather(true);
  // The game and its navigation already work on the season's panorama.
  // Leave a paint opportunity before constructing the interactive town.
  on(document,'DOMContentLoaded',()=>requestAnimationFrame(()=>setTimeout(startLandscape,0)));
  document.querySelector('[data-place="home"]').setAttribute('aria-pressed','true');
})();
