/* The field belongs to the archive, so opening a film never restarts its sky. */
window.startFilmEntrance = function startFilmEntrance(root, scene, shelf, cards, turns) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let preview, engine, disposed = false, started = false;
  let frame = 0, previous = 0, elapsed = 0, revealedAt = 0, nextPack = 0, nextModel = 0;
  let pendingShelf = !shelf.hidden && !reduced.matches;
  const stagger = 150;
  const signal = new AbortController();

  function ready() {
    pendingShelf=false;
    root.dataset.arrival='ready';
    shelf.inert=false;
    cards.forEach(card=>{card.inert=false;});
  }
  if (pendingShelf) {
    root.dataset.arrival='field';
    shelf.inert=true;
  } else ready();

  function startField(now) {
    scene.dataset.introStarted=String(now);
    preview=window.createFilmGlyphPreview(scene);
    if (location.protocol==='file:') return;
    // Import only on the films route. The 2D field supplies the first paint and
    // continues indefinitely if this device can't run the full optical effect.
    import('./film-neon-glyphs.js?v=54').then(()=>{
      if (disposed) return;
      engine=window.createFilmNeonGlyphs(scene,{
        onReady(){
          if (disposed) return;
          scene.dataset.engine='webgl';
          preview.setVisible(false);
        },
        onFailure(){
          if (disposed) return;
          preview.setVisible(true);
          scene.dataset.engine='canvas';
        }
      });
    }).catch(()=>{/* The visible field is already moving. */});
  }
  function advance(now) {
    frame=0;
    if (disposed || document.hidden) return;
    if (!scene.clientWidth || !scene.clientHeight) {schedule();return;}
    if (!started) {
      started=true;
      startField(now);
      previous=now;
      schedule();
      return;
    }
    elapsed+=Math.min(80,now-previous);
    previous=now;
    if (nextModel<turns.length) {
      const i=nextModel++;
      if (cards[i].style.visibility!=='hidden') turns[i].enableModel();
    }
    if (pendingShelf) {
      if (reduced.matches || shelf.hidden) ready();
      else if (root.dataset.arrival==='field') {
        const front=cards[0].querySelector('.fp-body');
        const paintedPack=(front.complete && front.naturalWidth) || cards[0].classList.contains('fp-model-ready');
        if (elapsed>=610 && (paintedPack || elapsed>=1800)) {
          revealedAt=elapsed;
          root.dataset.arrival='packs';
          shelf.inert=false;
          cards.forEach(card=>{card.inert=true;});
        }
      }
      if (root.dataset.arrival==='packs') {
        const age=elapsed-revealedAt;
        while (nextPack<cards.length && age>=Math.min(nextPack,3)*stagger) {
          const i=nextPack++;
          if(cards[i].style.visibility!=='hidden') turns[i].arrive(i%2 ? 29 : -36);
          cards[i].inert=false;
        }
        if (age>=800+Math.min(cards.length-1,3)*stagger) ready();
      }
    }
    if (pendingShelf || nextModel<turns.length) schedule();
  }
  function schedule() {
    if (!disposed && !document.hidden && !frame) frame=requestAnimationFrame(advance);
  }
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(frame);frame=0;
    if (!document.hidden) {previous=performance.now();schedule();}
  },{signal:signal.signal});
  reduced.addEventListener('change',()=>{
    if (reduced.matches && pendingShelf) ready();
  },{signal:signal.signal});
  schedule();
  return {
    finish:ready,
    dispose(){
      disposed=true;signal.abort();cancelAnimationFrame(frame);
      engine?.dispose();preview?.dispose();
    }
  };
};
