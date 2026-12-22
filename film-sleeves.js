/* The heat seal and filled pouch are separate renders from the same surface. */
(() => {
  const folder = 'assets/film-packs/';
  const art = {
    afterglow: 'afterglow',
    'blue hour signal': 'blue-hour'
  };

  function layer(className, src) {
    const image = new Image();
    image.className = className;
    image.alt = '';
    image.draggable = false;
    image.decoding = 'async';
    image.src = src;
    return image;
  }

  window.createFilmSleeve = function createFilmSleeve(film, index) {
    const sleeve = document.createElement('span');
    sleeve.className = 'fs-sleeve';
    sleeve.setAttribute('aria-hidden', 'true');
    sleeve.dataset.poster = film.poster || '';
    sleeve.dataset.title = film.title;
    const edition = film.pack || art[(film.originalTitle || '').toLowerCase()] || 'silver';
    const body = folder + edition + '-body.webp?v=30';
    sleeve.style.setProperty('--fp-body-mask', 'url("' + body + '")');
    sleeve.append(layer('fp-body', body));
    if (edition === 'silver') {
      const label = document.createElement('span');
      label.className = 'fp-label';
      const legend = document.createElement('small');
      legend.textContent = 'FILM ' + String(index + 1).padStart(2, '0');
      const name = document.createElement('strong');
      name.textContent = film.title;
      label.append(legend, name);
      if (film.poster) label.append(layer('fp-label-still', film.poster));
      sleeve.append(label);
    }
    sleeve.append(layer('fp-seal', folder + edition + '-seal.webp?v=30'));
    return sleeve;
  };
})();
