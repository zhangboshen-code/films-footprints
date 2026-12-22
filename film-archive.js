/* Each film has one physical pack. The selected pack opens at its upper seam. */
window.mountFilmArchive = function mountFilmArchive(root, films) {
  const el = (tag, cls, value) => {
    const item = document.createElement(tag);
    item.className = cls;
    if (value !== undefined) item.textContent = value;
    return item;
  };
  const btn = (cls, text, label) => {
    const item = el('button', cls, text);
    item.type = 'button';
    item.setAttribute('aria-label', label);
    return item;
  };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const number = i => String(i + 1).padStart(2, '0');
  const controller = new AbortController();
  const options = {signal:controller.signal};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const dialog = root.closest('dialog');
  const shelf = el('section', 'fa-shelf');
  shelf.setAttribute('aria-label', '影片卡包');
  const stage = el('div', 'fa-stage');
  const tray = el('div', 'fa-tray');
  stage.append(tray);
  const footer = el('div', 'fa-info');
  const info = el('div', 'fa-readout');
  const counter = el('span', 'fa-count'), title = el('h3', 'fa-film-name'), subtitle = el('span', 'fa-film-data');
  info.append(counter, title, subtitle);
  info.setAttribute('aria-live', 'polite');
  const open = btn('fa-open', '撕开卡包　↗', '撕开当前卡包');
  const actions = el('div','fa-actions');
  actions.append(open);
  const nav = el('div', 'fa-nav');
  const hint = el('small', 'fa-hint', '横拖卡包可旋转');
  const prev = btn('fa-arrow', '←', '上一部影片'), next = btn('fa-arrow', '→', '下一部影片');
  nav.append(hint, prev, next);
  nav.hidden = films.length < 2;
  footer.append(info, actions, nav);
  shelf.append(stage, footer);
  const detail = el('div', 'fa-detail');
  detail.hidden = true;
  const sky = el('div','fa-neon-scene');
  sky.setAttribute('aria-hidden','true');
  sky.dataset.engine='canvas';
  root.classList.add('film-archive');
  root.dataset.screen='shelf';
  root.append(sky, shelf, detail);

  let entrance;
  const requested = new URLSearchParams(location.search).get('film');
  let active = requested ? Math.max(0, films.findIndex(f => f.pack === requested)) : 0;
  let position = active, animation = 0, lastFrame = 0, size = 0, narrow = false;
  let drag = null, suppressClick = 0, effect = null, opening = false;
  let detailCleanup = null, inDetail = false, navigatingBack = false;
  let wheelTime = 0, wheelSum = 0, wheelStepAt = -1000;
  const cards = films.map((film, i) => {
    const card = btn('fa-card', '', film.title);
    card.dataset.slot = i;
    if (film.featured) card.append(el('span','fa-recommend','推荐观看'));
    card.style.setProperty('--fa-delay', Math.min(i,3)*150+'ms');
    card.style.setProperty('--fa-drift', i%2 ? '15px' : '-15px');
    card.append(window.createFilmSleeve(film, i));
    for (const im of card.querySelectorAll('img')) im.draggable = false;
    const grip = el('span', 'fa-tear-zone');
    grip.setAttribute('aria-hidden', 'true');
    grip.append(el('span','fa-tear-tip','从缺口向右撕　→'));
    card.append(grip);
    tray.append(card);
    return card;
  });
  const turns = cards.map((card,i)=>window.createFilmPackTurn(card,films[i],i));
  // Order stays constant across the seam. The recommendation travels with its film.
  const ring = films.length >= 5;
  function offset(n) {
    return ring ? n - films.length * Math.round(n / films.length) : n;
  }
  function updateCards() {
    // Keep the full shelf in view on desktop, including both outer covers.
    const row = !narrow && films.length >= 3 && films.length <= 4;
    const group = films.length === 2 && !narrow ? (position - .5) * size * .88 : 0;
    cards.forEach((card, i) => {
      const d = offset(i - position), dist = Math.abs(d);
      if (ring) {
        const near = Math.min(1,dist), far = Math.max(0,dist-1);
        const shift = narrow ? d*.93 : Math.sign(d)*(.96*near+.79*far);
        const scale = narrow ? 1-.1*near : 1-.17*near-.093*far;
        const tilt = -d*(narrow?15:7);
        const y = size*(.045*near+.035*far);
        card.style.transform = 'translate(-50%,-50%) translate3d('+(size*shift)+'px,'+y+'px,'+(-size*.11*dist)+'px) rotateY('+tilt+'deg) rotateZ('+(d*1.7)+'deg) scale('+scale+')';
        card.style.setProperty('--fa-exposure', String(1-.13*dist));
        card.style.zIndex = String(100-Math.round(dist*10));
        const opacity=clamp(((narrow?1.57:2.52)-dist)*3,0,1);
        card.style.opacity = String(opacity);
        card.style.visibility = opacity ? 'visible' : 'hidden';
        if (opacity && entrance && root.dataset.arrival==='ready') turns[i].enableModel();
        return;
      }
      const x = row ? (i - (films.length - 1) / 2) * size * 1.17 : group + d * size * (narrow ? .91 : 1.22);
      const y = Math.min(1.5, dist) * size * .054;
      const z = -size * (row ? .17 : .41) * Math.min(3, dist);
      const lean = films.length === 1 ? -1 : (i % 2 ? 2.3 : -2.3);
      card.style.transform = 'translate(-50%, -50%) translate3d('+x+'px,'+y+'px,'+z+'px) rotateY('+clamp(-d*(row?6:19),-50,50)+'deg) rotateZ('+(lean+clamp(d*3,-4,4))+'deg)';
      card.style.setProperty('--fa-exposure', String(1 - Math.min(row ? .27 : .38, dist * .13)));
      card.style.zIndex = String(100-Math.min(90,Math.round(dist*10)));
      card.style.visibility = !row && dist > 2 ? 'hidden' : 'visible';
    });
  }
  function measure() {
    if (shelf.hidden) return;
    const width=stage.clientWidth;
    narrow=width<660;
    const fit = narrow ? .69 : ring ? .226 : films.length === 4 ? .205 : films.length === 3 ? .275 : .69;
    size = Math.max(40, Math.min(stage.clientHeight*.52, width*fit, 460));
    stage.style.setProperty('--fa-card-width', size+'px');
    updateCards();
  }
  function tick(time) {
    const dt = lastFrame ? Math.min(70,time-lastFrame) : 16;
    lastFrame = time;
    position += (active-position)*(1-Math.exp(-dt/80));
    if (Math.abs(active-position)<.002) position=active;
    updateCards();
    animation = position === active ? 0 : requestAnimationFrame(tick);
  }
  function settle() {
    if (reduced.matches) {
      cancelAnimationFrame(animation);animation=0;position=active;updateCards();
    } else if (!animation) {
      lastFrame=0;animation=requestAnimationFrame(tick);
    }
  }
  function discardEffect() {
    if (effect) {effect.dispose();effect=null;turns[active].tear(false);}
    else if (opening) {turns[active].grab();turns[active].release();}
    opening=false;
    shelf.classList.remove('fa-tearing');
  }
  function clearLight() {
    const style=cards[active].style;
    style.removeProperty('--fp-light-x');style.removeProperty('--fp-light-y');
    turns[active].leave();
  }
  function select(index) {
    if (opening || drag?.type==='tear') return;
    const hadFocus = stage.contains(document.activeElement);
    clearLight();
    discardEffect();
    active = (index % films.length + films.length) % films.length;
    if (ring) position = active + offset(position-active);
    const film = films[active];
    counter.textContent = number(active)+' / '+number(films.length-1);
    title.textContent = film.title;
    if (film.edition) title.append(el('span','fa-edition',film.edition));
    subtitle.textContent = [film.edition ? '' : film.originalTitle,film.kind,film.runtime].filter(Boolean).join('   ·   ');
    open.setAttribute('aria-label','撕开《'+film.title+'》'+(film.edition||'')+'卡包');
    cards.forEach((card, i) => {
      card.classList.toggle('fa-current',i===active);
      card.tabIndex = i===active ? 0 : -1;
      card.setAttribute('aria-label',(i===active?'撕开':'选择')+'《'+films[i].title+'》'+(films[i].edition||'')+'卡包');
    });
    if (hadFocus) cards[active].focus({preventScroll:true});
    settle();
  }
  // Let the video decoder have priority while the projector is running.
  for (const event of ['playing','pause','ended','waiting']) {
    detail.addEventListener(event, e=>{
      if (e.target.tagName==='VIDEO') sky.dataset.playing=String(event==='playing');
    },{capture:true,signal:controller.signal});
  }
  function showFolio(index) {
    if (inDetail) return;
    inDetail=true;drag=null;
    entrance?.finish();
    root.dataset.screen='film';
    shelf.hidden=true;
    discardEffect();
    detail.hidden=false;
    detailCleanup=window.mountFilmFolio(detail,films[index],index,goBack);
  }
  function showShelf() {
    if (!inDetail) return;
    inDetail=false;navigatingBack=false;detailCleanup?.();detailCleanup=null;
    detail.replaceChildren();detail.hidden=true;shelf.hidden=false;
    root.dataset.screen='shelf';delete sky.dataset.playing;
    measure();open.focus({preventScroll:true});
  }
  function prepareTear() {
    clearLight();
    cancelAnimationFrame(animation);animation=0;position=active;updateCards();
    if (!effect) {
      window.prepareFilmScreening(films[active]);
      effect=window.createPackTear(cards[active]);
    }
    turns[active].tear(true);
    shelf.classList.add('fa-tearing');
    return effect;
  }
  function enter() {
    if (inDetail || opening) return;
    entrance?.finish();
    const index=active;
    opening=true;
    const openSeam=()=>{
      if (!opening || controller.signal.aborted) return;
      prepareTear().finish(()=>{
        if (!root.isConnected || controller.signal.aborted) return;
        history.pushState({...history.state,studioFilm:index},'');
        showFolio(index);
      });
    };
    if (effect) openSeam();
    else turns[active].faceFront(openSeam);
  }
  function goBack() {
    if (navigatingBack) return;
    if (Number.isInteger(history.state?.studioFilm)) {navigatingBack=true;history.back();}
    else showShelf();
  }
  function syncHistory() {
    if (location.hash !== '#films') return;
    const idx=history.state?.studioFilm;
    if (Number.isInteger(idx) && films[idx]) {
      if (!inDetail) {position=idx; select(idx);showFolio(idx);}
    }
    else showShelf();
  }
  dialog.addEventListener('cancel',event=>{
    if (!inDetail && !opening && drag?.type!=='tear') return;
    event.preventDefault();event.stopImmediatePropagation();
    if (!inDetail) {drag=null;discardEffect();}
    else if (!document.fullscreenElement) goBack();
  },{capture:true,signal:controller.signal});
  prev.onclick=()=>select(active-1);next.onclick=()=>select(active+1);open.onclick=enter;
  stage.onclick=e=>{
    if ((e.detail && performance.now()<suppressClick) || opening) return;
    const card=e.target.closest('.fa-card');
    if (!card) return;
    const slot=Number(card.dataset.slot);
    if (slot===active) enter();else select(slot);
  };
  stage.addEventListener('wheel',e=>{
    if (films.length<2 || e.ctrlKey) return;
    e.preventDefault();
    if (opening || drag) return;
    const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
    const time=performance.now(),gap=time-wheelTime;wheelTime=time;
    if(gap>170 || Math.sign(wheelSum)!==Math.sign(delta))wheelSum=0;
    if(time-wheelStepAt<330)return;
    wheelSum+=delta*(e.deltaMode===1?16:e.deltaMode===2?size:1);
    if(Math.abs(wheelSum)>20){select(active+Math.sign(wheelSum));wheelSum=0;wheelStepAt=time;}
  },{passive:false,signal:controller.signal});
  stage.addEventListener('pointermove',e=>{
    if (drag || opening || reduced.matches || !finePointer.matches || e.pointerType!=='mouse') return;
    const card=cards[active];
    if (!card.contains(e.target)) {clearLight();return;}
    const rect=card.getBoundingClientRect();
    const u=clamp((e.clientX-rect.left)/rect.width,0,1);
    const v=clamp((e.clientY-rect.top)/rect.height,0,1);
    turns[active].hover(2*u-1,2*v-1);
    if (!card.classList.contains('fp-model-ready')) {
      card.style.setProperty('--fp-light-x',(u*100)+'%');
      card.style.setProperty('--fp-light-y',(v*100)+'%');
    }
  },options);
  stage.addEventListener('pointerleave',()=>{if(!drag && !opening) clearLight();},options);
  stage.addEventListener('pointerdown',e=>{
    if (opening || e.button!==0 || !e.isPrimary) return;
    const current=e.target.closest('.fa-current');
    const seam=current?.dataset.seam==='true' && !!e.target.closest('.fa-tear-zone');
    if (!current && films.length<2) return;
    drag={type:seam?'tear':current?'turn':'browse',id:e.pointerId,x:e.clientX,y:e.clientY,
      from:position,slot:active,moved:false,progress:0};
  },options);
  window.addEventListener('pointermove',e=>{
    if (!drag || drag.id!==e.pointerId) return;
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
    if (!drag.moved && e.pointerType==='touch' && Math.abs(dy)>10 && Math.abs(dy)>Math.abs(dx)*1.4) {
      drag=null;suppressClick=performance.now()+380;return;
    }
    if (!drag.moved && Math.abs(dx)<6) return;
    if (!drag.moved) {
      stage.setPointerCapture(e.pointerId);
      if (drag.type==='browse') {cancelAnimationFrame(animation);animation=0;}
      if (drag.type==='turn') {drag.angle=turns[active].grab();stage.classList.add('fa-turning');}
      if (drag.type==='tear') prepareTear();
    }
    drag.moved=true;
    if (drag.type==='tear') {
      drag.progress=clamp(dx/Math.max(80,size*.83),0,1);
      effect.set(drag.progress);
    } else if (drag.type==='turn') {
      turns[active].drag(drag.angle+dx*320/Math.max(1,size),reduced.matches?0:clamp(-dy/size*32,-14,14));
    } else {
      const nextPosition=drag.from-dx/Math.max(80,size*.9);
      position=ring ? nextPosition : clamp(nextPosition,0,films.length-1);
      updateCards();
    }
  },options);
  function endDrag(e) {
    if (!drag || drag.id!==e.pointerId) return;
    const finished=drag;drag=null;
    if (!finished.moved) return;
    suppressClick=performance.now()+380;
    if (finished.type==='tear') {
      if (e.type==='pointerup' && finished.progress>=.57) enter();
      else discardEffect();
    } else if (finished.type==='turn') {
      stage.classList.remove('fa-turning');turns[active].release();
    } else {
      const dx=e.clientX-finished.x;
      let slot=Math.round(position);
      if(slot===finished.slot && Math.abs(dx)>Math.min(45,size*.2))slot-=Math.sign(dx);
      select(e.type!=='pointerup'?finished.slot:ring?slot:clamp(slot,0,films.length-1));
    }
  }
  window.addEventListener('pointerup',endDrag,options);
  window.addEventListener('pointercancel',endDrag,options);
  window.addEventListener('blur',()=>{
    if (drag) endDrag({pointerId:drag.id,type:'pointercancel',clientX:drag.x});
    if (!opening) clearLight();
  },options);
  stage.addEventListener('lostpointercapture',e=>{if (e.target===stage) endDrag(e);},options);
  window.addEventListener('keydown',e=>{
    if (shelf.inert || inDetail || opening || drag || !dialog.open || e.altKey || e.ctrlKey || e.metaKey || films.length<2) return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(active+(e.key==='ArrowLeft'?-1:1));}
  },options);
  window.addEventListener('popstate',syncHistory,options);
  const observer=new ResizeObserver(measure);observer.observe(stage);
  select(active);measure();syncHistory();
  entrance=window.startFilmEntrance(root,sky,shelf,cards,turns);
  return ()=>{controller.abort();entrance.dispose();cancelAnimationFrame(animation);observer.disconnect();discardEffect();turns.forEach(turn=>turn.dispose());detailCleanup?.();};
};
