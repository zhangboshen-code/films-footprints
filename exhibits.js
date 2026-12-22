/* Prepare only the room the visitor intends to enter. Scripts execute in
   declaration order, but downloads run together. A failed file can be retried. */
(() => {
  'use strict';
  const rooms = {
    notes: {styles:['journal','journal-article'], scripts:['journal-data','journal-transcripts','journal-editions','journal-essays','journal-article','journal']},
    films: {
      styles: ['film-archive','film-sleeves','film-tear','film-pack-turn','film-folio','film-entrance'],
      scripts: ['film-sleeves','film-tear','film-folio','film-pack-3d','film-pack-turn','film-glyph-preview','film-entrance','film-archive']
    }
  };
  const files = new Map(), styleSlots = new Map();
  const end = document.querySelector('link[href^="jelly-ui."]');
  function request(name, css) {
    const version = 56;
    const path = name + (css ? '.css' : '.js') + '?v=' + version;
    if (!files.has(path)) files.set(path, new Promise((resolve,reject) => {
      const element = document.createElement(css ? 'link' : 'script');
      element.onload = resolve;
      element.onerror = () => {
        element.remove();
        files.delete(path);
        reject(new Error(path));
      };
      if (css) {
        if (!styleSlots.has(path)) {
          const slot = document.createComment(name);
          end.before(slot);
          styleSlots.set(path, slot);
        }
        element.rel='stylesheet';
        element.href=path;
        styleSlots.get(path).before(element);
      } else {
        element.async=false;
        element.src=path;
        document.head.append(element);
      }
    }));
    return files.get(path);
  }
  function prepare(id) {
    const room = Object.hasOwn(rooms,id) && rooms[id];
    if (!room) return;
    if (!room.loading) room.loading = Promise.all([
      ...room.styles.map(name => request(name,true)),
      ...room.scripts.map(name => request(name,false))
    ]).catch(err => { room.loading=null; throw err; });
    return room.loading;
  }
  window.prepareExhibit=prepare;
  const warm = event => {
    const link=event.target.closest?.('[data-entry]');
    if (!link || link.contains(event.relatedTarget) || navigator.connection?.saveData ||
        /2g$/.test(navigator.connection?.effectiveType || '')) return;
    prepare(link.dataset.entry)?.catch(()=>{});
  };
  for(const name of ['pointerover','focusin']) document.addEventListener(name,warm,{passive:true});
  prepare(location.hash.slice(1).split("/")[0])?.catch(()=>{});
})();
