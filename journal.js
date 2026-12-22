/* Studio director's notebook. Data and all proof sheets are loaded on demand. */
(() => {
  'use strict';
  const make=(tag,cls,text)=>{
    const item=document.createElement(tag);
    if(cls)item.className=cls;
    if(text!=null)item.textContent=text;
    return item;
  };
  const btn=(cls,caption,action,label)=>{
    const b=make('button',cls,caption);
    b.type='button';
    if(label)b.setAttribute('aria-label',label);
    b.onclick=action;
    return b;
  };
  function group(cls,label){
    const g=make('div',cls);
    g.setAttribute('role','group');
    g.setAttribute('aria-label',label);
    return g;
  }
  const symbols={
    expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
    copy:'M9 8h11v13H9zM5 16H3V3h12v2',
    check:'M3 13l6 6L21 5', close:'M5 5l14 14M19 5L5 19',
    pen:'M4 16l-1 5 5-1L21 7l-4-4zM14 6l4 4M4 16l4 4',
    slate:'M3 10h18v11H3zM3 10l-1-5 18-3 1 5zM6 5l4 4M13 4l4 4M3 15h18M10 10l-4 5m11-5-4 5',
    zoom:'M10 6v8M6 10h8m2 6 5 5M18 10a8 8 0 1 0-16 0 8 8 0 1 0 16 0',
    reduce:'M6 10h8m2 6 5 5M18 10a8 8 0 1 0-16 0 8 8 0 1 0 16 0'
  };
  const sketch={
    blue:'<circle cx="56" cy="41" r="35" fill="#87badb" stroke="none" opacity=".48"/><path d="M12 16l21 13 26 13 9-5 10-4 21-17M78 33l18 31M59 42L44 72" stroke-dasharray="3 5"/><path d="M29 12l2 7 7 3-7 2-2 7-2-7-7-2 7-3zM95 11v13m-6-6h12M37 68l11 4m-7-8l3 13m50-17l4 9m-7-3l10-4"/><circle cx="59" cy="42" r="3" fill="#eee"/><circle cx="69" cy="37" r="3" fill="#eee"/><circle cx="79" cy="33" r="3" fill="#eee"/><path d="M20 39l5 11m-8-3l12-5"/>',
    job:'<path d="M14 56Q23 48 38 51Q36 15 60 15T84 51Q97 46 108 53Q96 66 62 66T14 56z" fill="#61616b"/><path d="M38 43q21 8 46-1v9q-22 8-46 0z" fill="#f5d29d"/><path d="M50 26q-5 4-5 10m13 34q-9-6-14 2t-11 1q8 12 25 2 11 8 23-1-7 2-10-1t-13-3"/>',
    selfie:'<path d="M17 23l52-3 9 46-57 1z" fill="#d7b28d"/><path d="M24 25l3 39m4-40 3 40m4-41 3 40m4-41 3 40m4-42 3 41m4-40 3 40M73 24l20 3 2 31-19 6zM54 67l-6 13m16-13 9 12"/><ellipse cx="97" cy="42" rx="12" ry="17" fill="#f5ce7e"/><ellipse cx="99" cy="42" rx="8" ry="12" fill="#5f7682"/><path d="M106 23l6-9m-2 17 8-4M96 13v6"/>',
    sideb:'<circle cx="54" cy="41" r="35" fill="#45565e"/><circle cx="54" cy="41" r="14" fill="#e78b65"/><circle cx="54" cy="41" r="2" fill="#fff"/><path d="M25 36q3-18 23-24M30 37q3-16 19-20M63 69q14-4 19-19M65 63q8-3 11-11" stroke="#e3d9bf"/><path d="M104 20l-2 32-25 16-4-7 22-13 2-27z" fill="#f7d995"/><circle cx="101" cy="20" r="7" fill="#e19d59"/>',
    moon:'<circle cx="70" cy="27" r="21" fill="#f3bd56" stroke="none"/><path d="M17 71l13-1 2-20 10-11 17-1 1 31 48-1-1-30-46 1m-2 28-2 4H43M34 51l8-10 9 1v10zM30 59l6 1m45 10-35 2m65-3-6 1M62 41l9 23 9-24 9 23 9-23 8 22m-81 14 90-1M7 63h14M12 57l12-1M13 70l8 1M98 18l4 1 1-6 1 6 5 1-5 1-1 5-1-5zM31 26l4-1m-2-2v5"/><circle cx="38" cy="69" r="6" fill="#f6ecd5"/><circle cx="93" cy="69" r="6" fill="#f6ecd5"/><circle cx="38" cy="69" r="2"/><circle cx="93" cy="69" r="2"/>',
    milo:'<circle cx="61" cy="42" r="36" fill="#7fbdc4" opacity=".45" stroke="none"/><path d="M36 37Q30 14 54 12Q83 5 89 24Q94 46 68 49Q44 54 36 37Z M47 48q-11 24 9 25t21-25M43 51q-14 2-13 13t12-1m33-14q12 8 17-5t-5-5M51 73l-3 7 11-1 1-5m7-1 2 5 8-3-3-5M23 18l7 5M19 29l8-1m65-14 6-6m-3 14 10-4"/><path d="M42 34q-2-14 15-15l12-2q14-1 14 13t-24 13Q44 46 42 34Z" fill="#294558"/><path d="M54 29l1 6m17-9v6" stroke="#c0f1ff" stroke-width="4"/>',
    paradise:'<path d="M79 43L118 17v58L79 53" fill="#e9ac65" stroke="none" opacity=".7"/><path d="M23 41l49-2 2 24-51 2zM73 45l14-7 2 20-15-4M33 64l-8 12m25-11 6 12m8-13 12 10M13 28l-5 13 7-2-6 12 15-1M28 56l33-1M30 49l12-1"/><circle cx="34" cy="26" r="14"/><circle cx="65" cy="21" r="17"/><circle cx="34" cy="26" r="4"/><circle cx="65" cy="21" r="5"/><path d="M36 16l-1 3m-8 6 2 1m11 4 2 2M63 10l1 3m10 5 3 1m-10 10 1 3m-13-9 2-1"/>',
    'one-more':'<circle cx="79" cy="26" r="21" fill="#e09872" opacity=".7" stroke="none"/><path d="M9 65l24-34 9 9 18-25 19 33 10-12 23 26-49-2-44 4m7-22 7 4 3-5m10-6 9-4 5 6 3-8 6 2M10 71q32-8 50 1 34-9 49-3M13 66l1 9q31-6 45 3 22-8 51-5l-1-8M20 33l-4-7 11-1m61 22 4 1 1-6"/>'
  };
  function graphic(name){
    const el=make('span',sketch[name]?'jn-sketch':'jn-icon');
    el.setAttribute('aria-hidden','true');
    el.innerHTML='<svg viewBox="0 0 '+(sketch[name]?'120 84':'24 24')+'" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="'+(sketch[name]?'2.1':'1.8')+'">'+(sketch[name]||'<path d="'+symbols[name]+'"/>')+'</svg>';
    return el;
  }
  function toggle(group,i){
    [...group.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  }
  function img(path,alt=''){
    const el=make('img');el.alt=alt;el.draggable=false;el.decoding='async';el.src=path;
    return el;
  }
  function focusGroup(g,i){
    g.children[i]?.focus({preventScroll:true});
  }
  window.mountJournal=(root,films,signal)=>{
    const books={...window.latestJournals,...window.studioJournals}, keys=films.map(f=>f.pack).filter(k=>books[k]);
    const manuscripts={...window.studioManuscripts,...window.latestManuscripts};
    const [,initial,initialScene]=location.hash.split('/');
    let pack,film,page,scene,slide,quote,base,zoom=false;
    const host=root.parentElement, reduce=matchMedia('(prefers-reduced-motion: reduce)');
    root.classList.add('jn-root');
    const nav=group('jn-tabs','按影片翻阅手记');
    const book=make('article','jn-book');
    const left=make('section','jn-left jn-page'),right=make('section','jn-right jn-page');
    const rings=make('div','jn-rings');
    rings.setAttribute('aria-hidden','true');
    for(let n=0;n<11;n++)rings.append(make('i'));
    book.append(left,rings,right);
    const head=make('div','jn-head'),filmTitle=make('h3'),details=make('span','jn-meta');
    head.append(graphic('slate'),filmTitle,details);
    const print=btn('jn-print','',showViewer);
    const cap=make('div','jn-cap');
    const capText=make('span');
    const enlarge=btn('jn-large','放大',showViewer,'放大当前图片');enlarge.prepend(graphic('expand'));
    cap.append(capText,enlarge);
    const roll=group('jn-roll','查看这场戏的不同素材');
    left.append(head,print,cap,roll);
    const sceneNav=group('jn-scenes','选择场景');
    const copy=make('div','jn-story');
    const caption=make('div','jn-title');
    const timing=make('div','jn-timing');
    const heading=make('h4'),copyText=make('p','jn-comment');
    const words=make('div','jn-words');
    const row=make('div','jn-row'),choices=group('jn-options','切换提示词或制作指令');
    const clipboard=btn('jn-copy','',copyWords),quoteBody=make('blockquote','jn-quote');
    clipboard.setAttribute('aria-live','polite');
    row.append(choices,clipboard);
    const origin=make('div','jn-origin');
    words.append(row,quoteBody,origin);
    copy.append(caption,copyText,words);
    right.append(sceneNav,copy);
    const article=make('div','jn-long');
    const modes=group('jn-modes','阅读方式');
    const essayBtn=btn('jn-mode','创作阐述',()=>readEssay());
    const sourceBtn=btn('jn-mode','分镜与原稿',()=>turn(page));
    essayBtn.prepend(graphic('pen'));sourceBtn.prepend(graphic('slate'));
    modes.append(essayBtn,sourceBtn);
    root.append(nav,modes,article,book);
    let disposeArticle, reading=false, essayRoll=null, essaySlide=0;
    const photos=()=>essayRoll||scene.photos;
    const photoIndex=()=>essayRoll?essaySlide:slide;
    function readEssay(first=false){
      reading=true;
      toggle(modes,0);
      book.hidden=true;article.hidden=false;
      if(!first && location.protocol!=='file:')history.replaceState(history.state,'','#notes/'+pack);
      host.scrollTop=0;
    }
    function showGroup(items,index){
      essayRoll=items;essaySlide=index;
      viewer.showModal();loadViewer();exit.focus({preventScroll:true});
    }
    const viewer=make('dialog','jn-viewer');
    viewer.setAttribute('aria-label','放大查看创作素材');
    const well=make('div','jn-well'),toolbar=make('div','jn-tools');
    const previous=btn('jn-move','上一张',()=>step(-1));
    const next=btn('jn-move','下一张',()=>step(1));
    const counter=make('span','jn-counter'),viewText=make('div','jn-view-title');
    const exit=btn('jn-close','关闭',()=>viewer.close());
    const magnify=btn('jn-zoom','',()=>setZoom(!zoom));
    exit.prepend(graphic('close'));
    toolbar.append(previous,counter,next,viewText,magnify,exit);
    viewer.append(well,toolbar);
    root.append(viewer);
    const poster=make('div','jn-poster');
    print.append(poster);
    const reader=make('dialog','jn-reader');
    reader.setAttribute('aria-labelledby','jn-reader-title');
    const readerBar=make('div','jn-readerbar');
    const readerTitle=make('h3');readerTitle.id='jn-reader-title';
    const readerInfo=make('p','jn-readerinfo');
    const readerContent=make('div','jn-manuscript');
    const readerCopy=btn('jn-copy','',()=>copyFrom(readerCopy,transcript,'复制全文'));
    const done=btn('jn-close','收起',()=>reader.close());done.prepend(graphic('close'));
    const openReader=btn('jn-read','展开原稿',readManuscript);
    const source=make('span');
    origin.append(source,openReader);
    readerBar.append(readerTitle,readerCopy,done);
    reader.append(readerBar,readerInfo,readerContent);root.append(reader);
    reader.oncancel=e=>e.stopPropagation();
    reader.onclose=()=>{readerContent.replaceChildren();clearTimeout(readerCopy.resetTimer);};
    let transcript='';
    function codeSelected(){return scene.prompts[quote][0].endsWith('代码');}
    function readManuscript(){
      const mv=pack==='one-more',list=mv&&!codeSelected();
      const [title,hint,body]=manuscripts[pack][list?'list':scene.slug];
      readerTitle.textContent=title;
      readerInfo.textContent=hint;
      transcript=body;
      resetCopy(readerCopy,'复制全文');
      readerContent.replaceChildren();
      if(mv){
        const pre=make('pre',list?'jn-cuts':'jn-script',body);
        readerContent.append(pre);
      }else{
        for(const segment of body.trim().split(/\n{2,}/)){
          const para=make('p');
          segment.split('\n').forEach((line,n)=>{
            const isTitle=line.length<54&&(/^(【.+】|SHOT\s*\d+|[0-9.：:]+[—–~-][0-9.：:]+\s*秒)/i.test(line)||line.endsWith('：'));
            if(n)para.append(document.createElement('br'));
            para.append(make(isTitle?'strong':'span','',line));
          });
          readerContent.append(para);
        }
      }
      reader.showModal();reader.scrollTop=0;done.focus({preventScroll:true});
    }
    function resetCopy(button,label){
      clearTimeout(button.resetTimer);
      button.replaceChildren(graphic('copy'),document.createTextNode(label));
    }
    async function copyFrom(button,text,baseLabel){
      let label='已复制';
      try{await navigator.clipboard.writeText(text);}
      catch{
        if(!button.isConnected||!button.offsetWidth)return;
        const tmp=make('textarea','jn-selection');
        tmp.value=text;tmp.readOnly=true;
        button.closest('dialog').append(tmp);tmp.select();
        try{if(!document.execCommand('copy'))label='请手动复制';}catch{label='请手动复制';}
        tmp.remove();button.focus({preventScroll:true});
      }
      if(signal.aborted)return;
      clearTimeout(button.resetTimer);
      button.replaceChildren(graphic(label==='已复制'?'check':'copy'),document.createTextNode(label));
      button.resetTimer=setTimeout(()=>resetCopy(button,baseLabel),1800);
    }
    function copyWords(){copyFrom(clipboard,scene.prompts[quote][1],'复制');}
    function chooseQuote(i){
      quote=i;resetCopy(clipboard,'复制');
      const [label,body]=scene.prompts[i];
      const code=codeSelected();
      toggle(choices,i);
      quoteBody.textContent=code?body:body.replace(/\n{2,}/g,'\n');
      quoteBody.classList.toggle('jn-code',code);
      source.textContent=pack==='blue'?(scene.slug==='orion'?'双语字幕节选':scene.slug==='table'?'分镜脚本节选':'录音稿节选'):code?'源代码节选':label==='创作指令'&&scene.slug==='campus'?'根据创作对话整理':label==='创作指令'||label==='改稿留言'?'创作对话原文节选':label==='选风格稿'?'试画提案节选':'提示词原稿节选';
      openReader.textContent=pack==='one-more'?(code?'展开代码':'查看剪辑表'):'展开原稿';
    }
    function pickFilm(k,which=-1,first=false){
      film=films.find(f=>f.pack===k);
      pack=k;
      base='assets/notes/'+pack+'/';
      toggle(nav,keys.indexOf(k));
      root.dataset.pack=k;
      filmTitle.textContent=film.title;
      details.textContent=(film.edition||film.kind)+'  /  '+film.runtime;
      sceneNav.replaceChildren(...books[k].map((s,i)=>btn('jn-chapter',s.tab,()=>turn(i))));
      disposeArticle?.();
      page=0;
      disposeArticle=window.buildJournalArticle(article,host,film,books[k],showGroup,turn);
      if (which<0)readEssay(first);
      else turn(which,first);
    }
    function turn(i,first=false){
      reading=false;
      toggle(modes,1);
      article.hidden=true;book.hidden=false;
      page=i;scene=books[pack][page];
      toggle(sceneNav,i);
      if(!first && location.protocol!=='file:'){
        history.replaceState(history.state,'','#notes/'+pack+'/'+scene.slug);
      }
      timing.textContent=(film.edition?'预告片':'成片')+'   '+scene.time;
      heading.textContent=scene.title;
      const lead=make('div');lead.append(timing,heading);
      caption.replaceChildren(lead,graphic(pack));
      copyText.textContent=scene.text;
      choices.replaceChildren(...scene.prompts.map(([label],n)=>btn('jn-option',label,()=>chooseQuote(n))));
      chooseQuote(0);
      roll.replaceChildren(...scene.photos.map(([key,label,desc],n)=>{
        const b=btn('jn-thumb','',()=>chooseImage(n),label+'，'+desc);
        b.append(img(base+key+'-s.webp'),make('span','',label));
        return b;
      }));
      chooseImage(0);
      if(!first){
        host.scrollTop=0;
        if(!reduce.matches)for(const item of [print,copy]){
          item.getAnimations().forEach(a=>a.cancel());
          item.animate([{opacity:.48,translate:'0 5px'},{opacity:1,translate:'0 0'}],{duration:290,easing:'ease-out'});
        }
      }
    }
    function chooseImage(i){
      slide=i;
      const [key,label,desc]=scene.photos[i];
      const time=/^t\d/.test(key)?Number(key.slice(1).replace('_','.')):null;
      const stamp=time===null?'':String(Math.floor(time/60)).padStart(2,'0')+':'+String(Math.floor(time%60)).padStart(2,'0')+' · ';
      const src=base+key+'.webp';
      toggle(roll,i);
      if(roll.scrollWidth>roll.clientWidth)roll.scrollLeft+=(roll.children[i].getBoundingClientRect().left-roll.getBoundingClientRect().left)-(roll.clientWidth-roll.children[i].offsetWidth)/2;
      const photo=img(src,desc);
      photo.onerror=()=>{if(!photo.isConnected)return;poster.replaceChildren(make('span','','图片加载失败，点击重试'));};
      poster.replaceChildren(photo);
      print.setAttribute('aria-label','放大图片，'+desc);
      capText.textContent=stamp+desc;
      if(viewer.open)loadViewer();
    }
    function step(by){
      const len=photos().length;
      const nextIndex=(photoIndex()+len+by)%len;
      if(essayRoll){essaySlide=nextIndex;loadViewer();}
      else chooseImage(nextIndex);
    }
    function loadViewer(){
      const [key,label,desc]=photos()[photoIndex()];
      viewText.textContent=label+' · '+desc;
      counter.textContent=(photoIndex()+1)+' / '+photos().length;
      const art=img(base+key+(/\.jpg$/.test(key)?'':'.webp'),desc);
      art.onerror=()=>art.isConnected&&well.replaceChildren(btn('jn-move','重新加载',loadViewer));
      well.replaceChildren(art);setZoom(false);
    }
    function showViewer(){
      if(!poster.querySelector('img')){chooseImage(slide);return;}
      viewer.showModal();
      loadViewer();exit.focus({preventScroll:true});
    }
    function setZoom(value,e){
      const photo=well.querySelector('img');
      if(!photo)return;
      const r=photo.getBoundingClientRect();
      const x=e&&r.width?(e.clientX-r.left)/r.width:.5;
      const y=e&&r.height?(e.clientY-r.top)/r.height:.5;
      zoom=value;
      if(value)photo.style.width=Math.max(1.9*r.width,Math.min(photo.naturalWidth,3*r.width))+'px';
      else photo.style.removeProperty('width');
      well.classList.toggle('is-close',value);
      magnify.replaceChildren(graphic(value?'reduce':'zoom'),document.createTextNode(value?'适应窗口':'放大'));
      if(value){
        well.scrollLeft=photo.offsetWidth*x-well.clientWidth/2;
        well.scrollTop=photo.offsetHeight*y-well.clientHeight/2;
      }else{well.scrollTop=well.scrollLeft=0;}
    }
    let drag=null;
    well.onpointerdown=e=>{
      if(e.target.tagName!=='IMG'||!e.isPrimary||e.button!==0)return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,l:well.scrollLeft,t:well.scrollTop};
      if(e.pointerType==='mouse')well.setPointerCapture(e.pointerId);
    };
    well.onpointermove=e=>{
      if(drag?.id!==e.pointerId||!zoom||e.pointerType!=='mouse')return;
      well.scrollTo(drag.l+drag.x-e.clientX,drag.t+drag.y-e.clientY);
    };
    well.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag=null;
      if(Math.hypot(dx,dy)<6)setZoom(!zoom,e);
      else if(!zoom && Math.abs(dx)>Math.max(42,Math.abs(dy)))step(dx<0?1:-1);
    };
    well.onpointercancel=()=>drag=null;
    viewer.onclose=()=>{essayRoll=null;drag=null;well.replaceChildren();};
    viewer.oncancel=e=>{e.stopPropagation();};
    root.closest('dialog').addEventListener('keydown',event=>{
      if(reader.open||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.defaultPrevented)return;
      const d=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0;
      if(!d)return;
      if(reading && !viewer.open && !nav.contains(event.target) && !modes.contains(event.target))return;
      event.preventDefault();
      if(viewer.open){step(d);return;}
      const g=event.target.closest('[role="group"]');
      if(g===nav||g===sceneNav||g===choices||g===modes){
        const i=g===nav?keys.indexOf(pack):g===sceneNav?page:g===modes?Number(!reading):quote;
        const n=(i+d+g.children.length)%g.children.length;
        g.children[n].click();focusGroup(g,n);
      }else{step(d);if(g===roll)focusGroup(roll,slide);}
    },{signal});
    keys.forEach(key=>{
      const f=films.find(f=>f.pack===key);
      const tab=btn('jn-tab',f.title,()=>pickFilm(key),f.folioTitle+(f.edition||'')+'创作手记');
      nav.append(tab);
    });
    const current=keys.includes(initial)?initial:keys[0];
    pickFilm(current,books[current].findIndex(v=>v.slug===initialScene),true);
    return ()=>{disposeArticle?.();clearTimeout(clipboard.resetTimer);clearTimeout(readerCopy.resetTimer);if(viewer.open)viewer.close();if(reader.open)reader.close();};
  };
})();
