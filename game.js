/* Each work owns its iframe and releases its scene when the visitor leaves. */
(() => {
  'use strict';
  const oceanUrl = 'ocean-shallows.html?v=54';
  const valleyUrl = 'valley.html?v=37';
  const works = {
    tidelight: {name:'潮灯守望', url:'tidelight.html?v=37', app:'TidelightApp', exit:'tidelight:exit'},
    ocean: {name:'海边自习室', url:oceanUrl, app:'OceanApp', exit:'ocean:exit'},
    valley: {name:'山谷来信', url:valleyUrl, app:'ValleyApp', exit:'valley:exit'}
  };
  const warmed = new Set();
  const warm = work => {
    const connection = navigator.connection;
    if (!works[work] || warmed.has(work) || connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '')) return;
    warmed.add(work);
    const assets = [works[work].url];
    if (work === 'tidelight') assets.push(
      'assets/tidelight/three-r170.js?v=4289682f7949',
      'assets/tidelight/watch.js?v=5f432eac9b8d',
      'assets/tidelight/landfall.webp'
    );
    if (work === 'valley') assets.push(
      'assets/vendor/three-r128.min.js?v=25', 'valley.css?v=25',
      'harbor-village.js?v=28', 'valley-scene.js?v=29'
    );
    if (work === 'ocean') {
      const bed = matchMedia('(pointer: coarse)').matches || innerWidth < 700 ? 1152 : 1792;
      assets.push('assets/vendor/three-r128.min.js', 'assets/ocean-art/bed-' + bed + '.webp');
      for (const species of ['manta','eagle','stingray','moon','nettle','reefshark','turtle','tang','butterfly']) {
        assets.push(`assets/ocean-thumbs/${species}.png?v=16`);
      }
    }
    for (const href of assets) {
      const link = document.createElement('link');
      link.rel='prefetch';link.href=href;link.fetchPriority='low';document.head.append(link);
    }
  };
  const onIntent = event => {
    const entry=event.target.closest?.('[data-entry]')?.dataset.entry;
    warm(entry==='game'?'tidelight':entry);
  };
  document.addEventListener('pointerover', onIntent, {passive: true});
  document.addEventListener('focusin', onIntent);
  window.mountGame = (container, work = 'tidelight') => {
    warmed.add(work);
    const dialog = container.closest('dialog');
    dialog?.classList.add('ocean-game-dialog');
    const selected=works[work];
    const chooser = document.createElement('nav');
    chooser.className = 'creative-works';
    chooser.setAttribute('aria-label', '切换创意编程作品');
    for (const [id, {name}] of Object.entries(works)) {
      const entry = document.createElement('a');
      entry.href = '#' + id;
      entry.textContent = name;
      if (id === work) {
        entry.setAttribute('aria-current','page');
        entry.onclick = event => event.preventDefault();
      } else entry.dataset.entry = id;
      chooser.append(entry);
    }
    dialog?.querySelector('.drawer-name')?.after(chooser);
    const frame = document.createElement('iframe');
    frame.className = 'ocean-game-frame';
    frame.title = selected.name;
    frame.src = selected.url;
    frame.allow = 'autoplay; fullscreen';
    frame.setAttribute('allowfullscreen','');
    container.append(frame);
    const receive = event => {
      if(event.source!==frame.contentWindow||event.origin!==location.origin)return;
      if(event.data?.type===selected.exit)document.querySelector('#return')?.click();
    };
    window.addEventListener('message',receive);
    return () => {
      try { frame.contentWindow?.[selected.app]?.dispose(); } catch (_) { /* document already gone */ }
      chooser.remove();
      window.removeEventListener('message',receive);
      frame.remove();
      dialog?.classList.remove('ocean-game-dialog');
    };
  };
})();
