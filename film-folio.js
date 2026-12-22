(() => {
  'use strict';

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(className, label, onClick) {
    const node = element('button', className, label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  function timestamp(seconds) {
    const total = Math.round(seconds * 100);
    return String(Math.floor(total / 6000)).padStart(2, '0') + ':' +
      String(Math.floor(total / 100) % 60).padStart(2, '0') + '.' +
      String(total % 100).padStart(2, '0');
  }

  function image(src, alt) {
    const img = element('img');
    img.src = src;
    img.alt = alt;
    img.decoding = 'async';
    return img;
  }

  let engine;
  function loadEngine() {
    if (!engine) engine = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'assets/vendor/hls.light-1.6.13.min.js';
      script.onload = () => resolve(window.Hls);
      script.onerror = () => { script.remove(); engine = null; reject(new Error('HLS')); };
      document.head.append(script);
    });
    return engine;
  }

  // Start decoding the selected poster and initializing HLS during the tear.
  // Do not fetch any other title or a full-bitrate video on the shelf.
  window.prepareFilmScreening = film => {
    if (film.poster) {
      const cover=new Image();
      cover.src=film.poster;
      cover.decode?.().catch(()=>{});
    }
    if (film.stream && window.MediaSource && !document.createElement('video').canPlayType('application/vnd.apple.mpegurl')) loadEngine().catch(()=>{});
  };

  // The hosted editions are single-rendition fMP4. For players without HLS
  // support, reuse the same media bytes in a contiguous, local MP4 object URL.
  async function assembleMovie(playlist, signal) {
    const base = new URL(playlist, document.baseURI);
    const read = async name => {
      const response = await fetch(new URL(name, base), {signal});
      if (!response.ok) throw Error('Film media ' + response.status);
      return response;
    };
    const index = await (await read(base)).text();
    const init = index.match(/#EXT-X-MAP:URI="(init\.mp4)"/)?.[1];
    const files = index.split(/\r?\n/).filter(line => /^v\d+\.m4s$/.test(line));
    if (!init || !files.length || files.length !== (index.match(/#EXTINF:/g)||[]).length) throw Error('Film playlist');
    files.unshift(init);
    const parts = [];
    let cursor = 0;
    async function worker() {
      while (cursor < files.length) {
        const i = cursor++;
        parts[i] = await (await read(files[i])).blob();
      }
    }
    await Promise.all(Array.from({length:4}, worker));
    return new Blob(parts, {type:'video/mp4'});
  }

  // Only the viewer can opt into the high-bitrate original. Changing pages,
  // switching back or closing the pack must not start a background download.
  function qualityControls(video, film, intro, error, signal) {
    const native = !!video.canPlayType('application/vnd.apple.mpegurl');
    if (location.protocol === 'file:') {
      video.src = film.offline || film.file;
      return;
    }
    const stream = !!film.stream;
    if (!stream) video.src = film.file;
    if (!stream && (!film.original || !(native || window.MediaSource))) return;
    const masterLabel=film.masterLabel || '4K';
    const localMp4 = film.original?.endsWith('.mp4');
    const row = element('div', 'ff-quality');
    row.setAttribute('role','group');
    row.setAttribute('aria-label','播放画质');
    const standard = button('ff-mode','高清', () => switchTo(false));
    const master = button('ff-mode','原画', () => switchTo(true));
    const status = element('small','ff-mode-note','1080p');
    status.setAttribute('role','status');
    master.title = localMp4 ? masterLabel+' 导出原画，按需读取' : '导出原画 · 约 372 MB，分段加载';
    row.append(standard,master,status);
    if (film.original) {
      fetch(film.original,{method:'HEAD',signal}).then(response=>{
        if (!signal.aborted && response.ok && (localMp4 ? response.headers.get('Content-Type')?.startsWith('video/mp4') : /mpegurl/i.test(response.headers.get('Content-Type')||''))) {
          const bytes = Number(response.headers.get('content-length'));
          if (localMp4 && bytes > 0) master.title = masterLabel+' 导出原画 · 约 ' + Math.round(bytes / 1e6) + ' MB，按需读取';
          intro.append(row);
        }
      }).catch(()=>{});
    }
    let player, source, original = stream ? null : false, position = 0, resume = false;
    function mark() {
      standard.setAttribute('aria-pressed', String(!original));
      master.setAttribute('aria-pressed', String(original));
    }
    function detach() {
      source?.abort();
      player?.destroy();
      player = null;
    }
    mark();
    signal.addEventListener('abort', detach, {once:true});
    if (stream) switchTo(false, false, !(native || window.MediaSource));
    async function switchTo(useMaster, failed=false, portable=false) {
      if ((original===useMaster && !portable) || signal.aborted) return;
      if (video.readyState>0 && !video.error) {
        position=video.ended ? 0 : video.currentTime;
        resume=!video.paused && !video.ended;
      }
      detach();
      original=useMaster;
      mark();
      error.hidden=true;
      source = new AbortController();
      const token=source.signal;
      const playlist=original ? !localMp4 && film.original : !portable && stream && film.stream;
      const fallback=()=>{if (!token.aborted) switchTo(false,true,!useMaster);};
      status.textContent=portable?'兼容播放 · 1080p':failed?'原画暂不可用，已切回高清':original?'正在载入原画…':'1080p';
      if (original || playlist) video.addEventListener('error',fallback,{signal:token});
      const play=()=>{
        if (resume && !intro.closest('.ff-screening')?.inert) video.play().catch(()=>{});
      };
      try {
        if (playlist && !native) {
          const Hls=await loadEngine();
          if(token.aborted) return;
          if (!Hls?.isSupported()) return fallback();
          if(video.readyState>0) {
            position=video.ended ? 0 : video.currentTime;
            resume=!video.ended && !video.paused;
          }
          player=new Hls({startPosition:position,maxBufferLength:16,maxMaxBufferLength:24,
            backBufferLength:8,maxBufferSize:20000000,enableWorker:true});
          player.on(Hls.Events.ERROR,(_,data)=>{ if(data.fatal) fallback(); });
          player.on(Hls.Events.MANIFEST_PARSED,play);
          player.loadSource(playlist);
          player.attachMedia(video);
        } else {
          if (portable && stream) {
            const note=element('p','ff-error','正在载入兼容版…');
            video.parentElement?.append(note);
            token.addEventListener('abort',()=>note.remove(),{once:true});
            let movie;
            try { movie=await assembleMovie(film.stream,token); }
            finally { note.remove(); }
            if (token.aborted) return;
            const url=URL.createObjectURL(movie);
            token.addEventListener('abort',()=>URL.revokeObjectURL(url),{once:true});
            video.src=url;
          } else video.src=playlist || (original ? film.original : film.file);
          if(position>0) video.currentTime=position;
          play();
        }
        if(original) video.addEventListener('loadeddata',()=>{
          status.textContent=localMp4?masterLabel+' · 原始码率':'1080p · 原始码率';
        },{once:true,signal:token});
      } catch {
        if (token.aborted) return;
        if (portable) { error.hidden=false; source.abort(); }
        else fallback();
      }
    }
  }

  window.mountFilmFolio = function mountFilmFolio(root, film, index, back) {
    const events = new AbortController();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const folio = element('section', 'ff-folio');
    if (film.ratio) folio.style.setProperty('--ff-ratio', film.ratio);
    if (film.pack) folio.dataset.pack=film.pack;
    const displayTitle = (film.folioTitle || '《'+film.title+'》') + (film.edition || '');
    folio.setAttribute('aria-label', displayTitle + ' · 作品片册');
    const top = element('header', 'ff-top');
    const leave = button('ff-back', '←　返回卡包', back);
    const caseId = element('span', 'ff-case', 'FILM / ' + String(index + 1).padStart(2, '0'));
    top.append(leave, caseId);

    const rail = element('div', 'ff-rail');
    const screening = element('article', 'ff-page ff-screening');
    screening.setAttribute('aria-label', '影片放映');
    const intro = element('div', 'ff-intro');
    const title = element('h3', 'ff-title', film.folioTitle || film.title);
    if (film.edition) title.append(element('span','ff-edition',film.edition));
    const meta=element('div','ff-meta');
    const journal=element('a','ff-journal');
    journal.href='#notes/'+film.pack;
    journal.dataset.journal=film.pack;
    journal.setAttribute('aria-label','阅读'+displayTitle+'创作手记');
    journal.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" aria-hidden="true"><path d="M12 6Q7 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 2v14"/><path d="M16 4v7l1.6-1.6 1.6 1.6V3.5"/></svg>创作手记';
    meta.append(element('p', 'ff-eyebrow', [film.kind, film.runtime].filter(Boolean).join('　/　')), journal);
    intro.append(meta,title);
    if (film.originalTitle) {
      const english = element('p', 'ff-original', film.originalTitle);
      english.lang = 'en';
      intro.append(english);
    }
    if (film.author) intro.append(element('p','ff-byline',film.author));
    if (film.description) intro.append(element('p', 'ff-description', film.description));
    const video = element('video', 'ff-film');
    function cue(seconds, name, still) {
      const mark = timestamp(seconds).slice(0,5);
      const play = button(still?'ff-cut':'ff-cue','',()=>{
        const seek=()=>{video.currentTime=seconds;};
        if (video.readyState) seek();
        else video.addEventListener('loadedmetadata',seek,{once:true,signal:events.signal});
        video.play().catch(()=>{});
        if (matchMedia('(max-height:480px)').matches) screening.scrollTop=0;
      });
      play.setAttribute('aria-label','从 '+mark+' 播放，'+name);
      if (still) {
        const preview = image(still, '');
        preview.loading = 'lazy';
        play.append(preview);
      }
      play.append(element('span','',mark));
      return play;
    }
    if (film.productionNotes?.length) {
      const notes = element('section', 'ff-notes');
      notes.setAttribute('aria-label', '制作阐述');
      if (film.productionNotes.some(n=>Number.isFinite(n.seconds))) {
        const head=element('header','ff-notes-head');
        head.append(element('h4','','制作阐述'),element('span','','点击时间码看片段'));
        notes.append(head);
      }
      let reveal;
      for (const {heading, timing, seconds, text, spoiler, pairs} of film.productionNotes) {
        if (!heading) {
          notes.append(element('p', '', text));
          continue;
        }
        if (spoiler && !reveal) {
          reveal=element('details','ff-spoiler');
          reveal.append(element('summary','','结尾的剪辑与镜头对照（含剧透）'));
          notes.append(reveal);
        }
        const point = element('div', 'ff-note');
        const label = element('h4', 'ff-notes-title', heading);
        if (timing) label.append(element('span', 'ff-note-time', timing));
        if (Number.isFinite(seconds)) label.append(cue(seconds,heading));
        point.append(label, element('p', '', text));
        if (pairs) {
          const grid=element('div','ff-pairs');
          for (const pair of pairs) for (const shot of pair) {
            grid.append(cue(shot.seconds,shot.alt,'assets/gallery/'+film.pack+'/shot-'+shot.seconds+'.webp'));
          }
          point.append(grid);
        }
        (spoiler?reveal:notes).append(point);
      }
      intro.append(notes);
    }
    if (film.sampleLabel) intro.append(element('small', 'ff-credit', film.sampleLabel));

    const frame = element('div', 'ff-projector');
    video.preload = 'metadata';
    video.playsInline = true;
    video.controls = true;
    video.poster = film.poster;
    video.setAttribute('aria-label', '播放' + displayTitle);
    const error = element('p', 'ff-error', '影片暂时无法载入。');
    error.hidden = true;
    video.addEventListener('error', () => { error.hidden = false; }, {signal:events.signal});
    video.addEventListener('loadeddata', () => { error.hidden = true; }, {signal:events.signal});
    frame.append(video, error);
    qualityControls(video, film, film.masterLabel ? frame : intro, error, events.signal);
    // Only resume a playhead explicitly saved before opening this film's journal.
    const saved=history.state?.reading;
    if(saved?.pack===film.pack) {
      if(saved.time>0) video.addEventListener('loadedmetadata',()=>{
        if (!video.ended && saved.time<video.duration) video.currentTime=saved.time;
      },{once:true,signal:events.signal});
      requestAnimationFrame(()=>{if(!events.signal.aborted) screening.scrollTop=saved.top||0;});
    }
    journal.addEventListener('click',event=>{
      if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||event.button!==0)return;
      history.replaceState({...history.state,reading:{pack:film.pack,time:video.ended?0:video.currentTime,top:screening.scrollTop}},'');
    });
    screening.append(intro, frame);
    rail.append(screening);

    const pageNames = ['影片放映'];
    const stills = Array.isArray(film.stills) ? film.stills : [];
    let active = 0;
    if (stills.length) {
      const sheet = element('article', 'ff-page ff-shots');
      sheet.setAttribute('aria-label', '镜头选页');
      const selected = element('figure', 'ff-selected-shot');
      const large = image(stills[0], film.title + ' · 镜头 01');
      const caption = element('figcaption', 'ff-caption');
      const shotId = element('strong');
      const time = element('span', 'ff-time');
      caption.append(shotId, time);
      selected.append(large, caption);
      const catalogue = element('div', 'ff-shot-index');
      catalogue.append(element('h3', 'ff-shots-title', '镜头选页'));
      const thumbs = element('div', 'ff-thumbs');
      const selector = [];
      let shotIndex = 0;
      const jump = button('ff-jump', '从此处播放　↗', () => {
        go(0, true);
        const seconds = film.stillTimes?.[shotIndex];
        if (Number.isFinite(seconds)) video.currentTime = seconds;
        video.focus({preventScroll:true});
        video.play().catch(() => {});
      });
      function selectShot(i) {
        shotIndex = i;
        const number = String(i + 1).padStart(2, '0');
        large.alt = film.title + ' · 镜头 ' + number;
        large.src = stills[i];
        shotId.textContent = '镜头 ' + number + (film.shotNames?.[i] ? '　' + film.shotNames[i] : '');
        const seconds = film.stillTimes?.[i];
        const hasTime = Number.isFinite(seconds) && seconds >= 0;
        time.textContent = hasTime ? timestamp(seconds) : '';
        jump.hidden = !hasTime;
        selector.forEach((el, k) => el.setAttribute('aria-pressed', String(k === i)));
      }
      stills.forEach((source, i) => {
        const thumb = button('ff-thumb', '', () => selectShot(i));
        const number = String(i + 1).padStart(2, '0');
        const label = number + (film.shotNames?.[i] ? '　' + film.shotNames[i] : '');
        thumb.setAttribute('aria-label', '查看镜头 ' + label);
        thumb.append(image(source, ''), element('span', '', label));
        thumbs.append(thumb);
        selector.push(thumb);
      });
      selectShot(0);
      catalogue.append(thumbs, jump);
      sheet.append(selected, catalogue);
      rail.append(sheet);
      pageNames.push('镜头选页');
    }

    const nav = element('nav', 'ff-nav');
    nav.setAttribute('aria-label', '片册章节');
    const tabs = pageNames.map((name, i) => {
      const tab = button('ff-chapter', '', () => go(i));
      tab.append(element('span', '', String(i + 1).padStart(2, '0')), document.createTextNode(name));
      nav.append(tab);
      return tab;
    });
    folio.append(top, rail);
    if (tabs.length > 1) folio.append(nav);
    root.append(folio);

    function selectPage(i) {
      if (i !== 0) video.pause();
      active = i;
      Array.from(rail.children).forEach((page, n) => { page.inert = n !== i; });
      tabs.forEach((tab, n) => {
        if (n === i) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
      });
    }
    function go(i, immediately = false) {
      if (i < 0 || i >= pageNames.length) return;
      rail.scrollTo({left: rail.clientWidth * i, behavior: immediately || reduced.matches ? 'instant' : 'smooth'});
      if (immediately) selectPage(i);
    }
    selectPage(0);
    rail.addEventListener('scroll', () => {
      if (!rail.clientWidth) return;
      const i = Math.max(0, Math.min(tabs.length - 1, Math.round(rail.scrollLeft / rail.clientWidth)));
      if (active !== i) selectPage(i);
    }, {passive:true, signal:events.signal});

    const resize = new ResizeObserver(() => go(active, true));
    resize.observe(rail);

    let wheelSum = 0, lastWheel = -Infinity;
    rail.addEventListener('wheel', event => {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const page = rail.children[active];
      const down = event.deltaY > 0;
      if (down ? page.scrollTop + page.clientHeight < page.scrollHeight - 1 : page.scrollTop > 1) return;
      const now = performance.now();
      if (now - lastWheel > 200 || Math.sign(wheelSum) !== Math.sign(event.deltaY)) wheelSum = 0;
      lastWheel = now;
      const target = active + (down ? 1 : -1);
      if (target < 0 || target >= pageNames.length) return;
      event.preventDefault();
      wheelSum += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? page.clientHeight : 1);
      if (Math.abs(wheelSum) >= 36) { wheelSum = 0; go(target); }
    }, {passive:false, signal:events.signal});

    folio.addEventListener('keydown', event => {
      if (event.altKey || event.metaKey || event.ctrlKey || document.fullscreenElement) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); back(); return; }
      if (event.target === video) return;
      const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!direction) return;
      const next = active + direction;
      if (next < 0 || next >= tabs.length) return;
      event.preventDefault();
      tabs[next].focus({preventScroll:true});
      go(next);
    }, {signal:events.signal});
    leave.focus({preventScroll:true});

    return () => {
      events.abort();
      resize.disconnect();
      video.pause();
      video.removeAttribute('src');
      video.load();
      folio.remove();
    };
  };
})();

