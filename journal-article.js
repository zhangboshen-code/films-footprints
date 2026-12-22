/* Long-form reading and original production sheets share the same scene records. */
(() => {
  const make=(tag,cls='',text)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text!=null)n.textContent=text;
    return n;
  };
  const control=(cls,label,action)=>{
    const b=make('button',cls,label);
    b.type='button';b.onclick=action;
    return b;
  };
  const art={
    blue:[['t340_5','t355'],['booth','t265']],
    job:[['t4','t8'],['interview','t28']],
    selfie:[['work','t10'],['image','t66']],
    sideb:[['street','t42'],['stage','t62']],
    moon:[['lantern-board','t157'],['test8.jpg','test9.jpg'],['bridge-board','t228']],
    milo:[['lineup','t22'],['repair-board','t51_4']],
    paradise:[['p6','t23_8'],['p9','p10']],
    'one-more':[['t53_9','t60_6'],['pose','t74_7']]
  };
  window.buildJournalArticle=(root,host,film,scenes,view,turn)=>{
    const {pack,title,kind,runtime,poster}=film, data=window.filmEssays[pack];
    const images=new Map(scenes.flatMap(s=>s.photos).map(p=>[p[0],p]));
    images.set('test8.jpg',['test8.jpg','试做画面','月亮先有了蜡笔质感，车身仍在三维空间里。']);
    images.set('test9.jpg',['test9.jpg','试做画面','换到二维后，车轮在转，车身与背景的相对位置几乎没变。']);
    const book=make('div','ja-layout'),aside=make('aside','ja-aside');
    const contents=make('nav','ja-toc');
    contents.setAttribute('aria-label','本篇目录');
    const pdf=make('a','ja-pdf','下载图文版 PDF');
    pdf.href='assets/notes/'+pack+'/journal.pdf';
    pdf.download=film.folioTitle+(film.edition||'')+'创作手记.pdf';
    pdf.innerHTML='<svg width="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" fill="none" aria-hidden="true"><path d="M5 2h9l5 5v15H5zM14 2v6h5M12 10v8m-3-3 3 3 3-3"/></svg><span>下载图文版 PDF</span>';
    const navTitle=make('strong','',title+(film.edition?' · 预告片':''));
    const main=make('article','ja-article');
    const head=make('header','ja-head');
    const byline=make('p','ja-byline',[kind,runtime,'张博深'].join('　/　'));
    const hero=make('img','ja-hero');
    hero.alt=film.folioTitle+'影片画面';hero.decoding='async';hero.src=poster;
    head.append(byline,make('h3','',film.folioTitle+(film.edition||'')),make('p','ja-lead',data.lead),hero);
    const sections=[],entries=[];
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const jump=n=>{
      const y=n.getBoundingClientRect().top-host.getBoundingClientRect().top+host.scrollTop;
      const pad=aside.offsetWidth>book.clientWidth*.6?aside.offsetHeight+12:23;
      host.scrollTo({top:y-pad,behavior:reduce.matches?'instant':'smooth'});
      n.focus({preventScroll:true});
    };
    function section(label,short=label){
      const article=make('section','ja-chapter');
      article.tabIndex=-1;
      article.append(make('h4','',label));
      const b=control('ja-link',short,()=>jump(article));
      sections.push(article);entries.push(b);
      contents.append(b);main.append(article);
      return article;
    }
    const prose=(where,lines)=>lines.forEach(line=>where.append(make('p','',line)));
    function table(where,cols,rows){
      const t=make('table','ja-table'),thead=t.createTHead(),tr=thead.insertRow(),body=t.createTBody();
      for(const col of cols){const h=make('th','',col);h.scope='col';tr.append(h);}
      for(const row of rows){
        const r=body.insertRow();
        row.forEach((part,i)=>{
          const cell=make(i?'td':'th','',part);
          if(i)cell.dataset.column=cols[i];else cell.scope='row';
          r.append(cell);
        });
      }
      where.append(t);
    }
    function spread(where,index){
      const group=art[pack][index].map(id=>images.get(id));
      const strip=make('div','ja-strip');
      group.forEach(([key,label,desc],i)=>{
        const fig=make('figure');
        const link=control('ja-print','',()=>view(group,i));
        link.setAttribute('aria-label','放大'+desc);
        const im=make('img');im.alt=label;im.loading='lazy';im.decoding='async';
        im.src='assets/notes/'+pack+'/'+key+(key.endsWith('.jpg')?'':'.webp');
        link.append(im);fig.append(link,make('figcaption','',desc));strip.append(fig);
      });
      where.append(strip);
    }
    main.append(head);
    prose(section('基础信息与作品概述','作品概述'),data.overview);
    prose(section('创意来源与核心立意','创意与立意'),data.idea);
    const story=section('内容与叙事结构','叙事结构');
    if(pack==='blue'){
      const spoiler=make('details','ja-spoiler');
      spoiler.append(make('summary','','展开完整叙事表（含结局）'));
      table(spoiler,['段落','画面与情节','叙事作用'],data.story);
      story.append(make('p','ja-warning','下文涉及结局，建议看完影片再读。'),spoiler);
    }else table(story,['段落','画面与情节','叙事作用'],data.story);
    const style=section('艺术风格与视觉系统','视觉系统');
    prose(style,data.look);spread(style,0);
    table(section(pack==='one-more'?'代码动画与工具分工':'AIGC 应用与制作分工','工具与分工'),['环节','工具与素材','具体用途'],data.tools);
    const steps=section('全流程创作工作流','创作流程');
    for(const [name,body] of data.workflow)steps.append(make('h5','',name),make('p','',body));
    const review=section('关键技术难点与迭代复盘','迭代复盘');
    if(pack==='moon')spread(review,1);
    table(review,['难点','问题','处理方式'],data.review);spread(review,pack==='moon'?2:1);
    const archive=section(pack==='one-more'?'创作指令与代码节选':pack==='blue'?'分镜、台词与录音稿':'核心提示词与镜头参数','镜头原稿');
    scenes.forEach((s,i)=>{
      const block=make('div','ja-excerpt');
      const h=make('h5');h.append(make('time','',s.time),document.createTextNode(s.title));
      const [label,body]=s.prompts[0];
      const details=make('details');
      details.append(make('summary','',label+' · 节选'),make('blockquote','',body));
      const full=control('ja-sheet','查看「'+s.tab+'」分镜与原稿',()=>turn(i));
      block.append(h,make('p','',s.text),details,full);archive.append(block);
    });
    prose(section('声音与字幕方案','声音与字幕'),data.sound);
    prose(section('素材来源与使用范围','素材来源'),data.materials);
    prose(section('个人创作与取舍','创作取舍'),data.author);
    main.append(control('ja-top','回到篇首',()=>host.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'})));
    aside.append(navTitle,pdf,contents);
    book.append(aside,main);
    root.replaceChildren(book);
    let frame=0;
    function mark(){
      frame=0;
      if(root.hidden)return;
      const y=host.getBoundingClientRect().top+Math.max(154,host.clientHeight*.28);
      let item=0;
      sections.forEach((section,i)=>{if(section.getBoundingClientRect().top<y)item=i;});
      if(host.scrollHeight-host.scrollTop-host.clientHeight<4)item=sections.length-1;
      if(entries[item].getAttribute('aria-current')==='location')return;
      entries.forEach((t,i)=>i===item?t.setAttribute('aria-current','location'):t.removeAttribute('aria-current'));
      const a=entries[item].getBoundingClientRect(),b=contents.getBoundingClientRect();
      if(a.left<b.left||a.right>b.right)contents.scrollLeft+=a.left-b.left-12;
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(mark);};
    host.addEventListener('scroll',schedule,{passive:true});schedule();
    return ()=>{cancelAnimationFrame(frame);host.removeEventListener('scroll',schedule);};
  };
})();
