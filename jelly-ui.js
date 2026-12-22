/* JellyRadio motion adapted from the user's React Bits component for this
   buildless site. Keep native buttons, links and independent toggle semantics.
   The same damped springs drive X, width and delayed height independently. */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const selectors = '.hotspot,.speaker-hit,.lamp-hit,.mast-actions button,.view-controls button,#return,#intro-skip,.mobile-index .index-entry,.catalog .index-entry,.gx-tab,.gx-arrow,.gx-text-button,.gx-flip,.gx-reel,.gx-print,.reset-orbit,.hg-shutter';
  const groupSelector = '.gx-tabs,.mast-actions,.view-controls,.mobile-index,.gx-pagination';
  const records = new Map();
  const moving = new Set();
  let raf = 0, last = 0, scanQueued = false, hovered = null, pressed = null;

  function skinFor(control) {
    if (control.matches('.hotspot')) return control.querySelector('.hotspot-label');
    if (control.matches('.speaker-hit')) return control.querySelector('.speaker-toggle');
    if (control.matches('.lamp-hit')) return control.querySelector('.lamp-toggle');
    if (control.matches('.mobile-index .index-entry')) return control.querySelector('span');
    if (control.matches('.gx-reel')) return control.querySelector('.gx-reel-info strong');
    if (control.matches('.gx-print')) return control.querySelector('.gx-print-caption strong');
    if (control.matches('.catalog .index-entry')) return control.querySelector('strong');
    return control;
  }
  const unavailable = control => control.disabled || control.getAttribute('aria-disabled') === 'true';
  const selected = control => control.getAttribute('aria-pressed') === 'true' || control.getAttribute('aria-selected') === 'true';
  const groupFor = control => control.closest(groupSelector);
  function write(record) {
    const s = record.axes;
    record.skin.style.transform = `${record.base} translateX(${s[0].v.toFixed(3)}px) scale(${s[1].v.toFixed(4)},${s[2].v.toFixed(4)})`;
  }
  function draw(now) {
    raf = 0;
    const dt = Math.min(.04, Math.max(.001, (now - (last || now - 16.67)) / 1000));
    last = now;
    for (const record of moving) {
      if (!record.control.isConnected || !record.skin.isConnected) { moving.delete(record); continue; }
      let resting = true;
      for (const axis of record.axes) {
        if (now < axis.at) { resting = false; continue; }
        // Substeps keep these stiff springs stable even after a slow frame.
        const steps = Math.ceil(dt / .004), h = dt / steps;
        for (let i = 0; i < steps; i++) {
          axis.velocity += (-axis.k * (axis.v - axis.to) - axis.damping * axis.velocity) / axis.mass * h;
          axis.v += axis.velocity * h;
        }
        const tolerance = axis === record.axes[0] ? .015 : .0006;
        if (Math.abs(axis.v - axis.to) < tolerance && Math.abs(axis.velocity) < tolerance * 10) {
          axis.v = axis.to; axis.velocity = 0;
        } else resting = false;
      }
      write(record);
      if (resting) moving.delete(record);
    }
    if (moving.size) raf = requestAnimationFrame(draw);
    else last = 0;
  }
  function aim(record, x, scale, instant = false, distance = 0, down = false) {
    const now = performance.now(), k = 580 * (1 - .12 * Math.min(distance, 3));
    const values = reduce.matches ? [0, 1, 1] : [x, down ? .94 : scale, down ? .98 : scale];
    const stiffness = [k, k * 1.24, k * .86], masses = [.9, .8, .95], bounce = [.25, .55, .25];
    const inFlight = moving.has(record);
    record.axes.forEach((axis, i) => {
      axis.to = values[i]; axis.k = stiffness[i]; axis.mass = masses[i];
      axis.damping = 2 * Math.sqrt(axis.k * axis.mass) * (1 - bounce[i]);
      axis.at = now + (inFlight ? 0 : distance * 22) + (i === 2 && !down ? 45 : 0);
      if (instant || reduce.matches) { axis.v = axis.to; axis.velocity = 0; }
    });
    if (instant || reduce.matches) { moving.delete(record); write(record); }
    else {
      moving.add(record);
      if (!raf) raf = requestAnimationFrame(draw);
    }
  }
  function updateGroup(group, instant = false) {
    const controls = [...group.querySelectorAll('.jr-control')].filter(control => groupFor(control) === group && !control.hidden);
    if (!controls.length) return;
    const exclusive = group.matches('.gx-tabs');
    // Radio-like rows only move their selection when the app commits a value;
    // hovering an unselected option must not pretend it has been selected.
    const chosen = exclusive ? controls.find(selected) :
      controls.includes(pressed) ? pressed : controls.includes(hovered) ? hovered : null;
    const sel = controls.indexOf(chosen), compact = innerWidth <= 720;
    const swell = compact ? .055 : .10;
    const width = chosen ? records.get(chosen)?.skin.offsetWidth || chosen.offsetWidth : 0;
    const push = width * swell / 2 + (compact ? 1 : 2);
    const rtl = getComputedStyle(group).direction === 'rtl' ? -1 : 1;
    controls.forEach((control, i) => {
      const record = records.get(control);
      if (!record) return;
      const sameRow = chosen && Math.abs(control.offsetTop - chosen.offsetTop) < 10;
      // Wrapped rows retain their own geometry; only direct neighbours move.
      const distance = Math.abs(i - sel);
      const x = chosen && sameRow ? Math.sign(i - sel) * push * rtl : 0;
      const scale = unavailable(control) ? 1 : control === chosen ? 1 + swell : chosen && sameRow ? .985 : 1;
      aim(record, x, scale, instant, distance, pressed === control);
    });
  }
  function update(control, instant = false) {
    const record = records.get(control);
    if (!record) return;
    const group = groupFor(control);
    if (group) return updateGroup(group, instant);
    const highlighted = (control === hovered || control.matches(':focus-visible')) && !unavailable(control);
    aim(record, 0, highlighted ? 1.09 : 1, instant, 0, pressed === control);
  }
  function enhance(control) {
    if (records.has(control)) return;
    const skin = skinFor(control);
    if (!skin) return;
    const anchored = control.matches('.hotspot,.speaker-hit');
    control.classList.add('jr-control');
    skin.classList.add('jr-skin');
    if (skin === control) control.classList.add('jr-chip');
    if (control.matches('.gx-reel,.gx-print,.catalog .index-entry')) control.classList.add('jr-media-card');
    records.set(control, {control, skin, base: anchored ? 'translate(-50%, -50%)' : '',
      axes: [0, 1, 1].map(v => ({v, to: v, velocity: 0, at: 0, k: 580, mass: .9, damping: 30}))});
    update(control, true);
  }
  function scan() {
    scanQueued = false;
    document.querySelectorAll(selectors).forEach(enhance);
    for (const [control, record] of records) {
      if (!control.isConnected || !record.skin.isConnected) { moving.delete(record); records.delete(control); }
    }
  }
  function scheduleScan() {
    if (!scanQueued) { scanQueued = true; queueMicrotask(scan); }
  }
  const controlAt = event => event.target instanceof Element ? event.target.closest('.jr-control') : null;
  document.addEventListener('pointerover', event => {
    if (!fine.matches || event.pointerType === 'touch') return;
    const control = controlAt(event);
    if (!control || unavailable(control) || control.contains(event.relatedTarget)) return;
    const old = hovered; hovered = control;
    if (old && old !== control) update(old);
    update(control);
  });
  document.addEventListener('pointerout', event => {
    const control = controlAt(event);
    if (!control || control.contains(event.relatedTarget)) return;
    if (hovered === control) { hovered = null; update(control); }
  });
  document.addEventListener('pointerdown', event => {
    const control = controlAt(event);
    if (!control || unavailable(control) || event.button !== 0 || !event.isPrimary) return;
    pressed = control; update(control);
  }, {passive: true});
  const release = () => {
    const control = pressed; pressed = null;
    if (control) update(control);
  };
  document.addEventListener('pointerup', release, {passive: true});
  document.addEventListener('pointercancel', release, {passive: true});
  document.addEventListener('focusin', event => { const control = controlAt(event); if (control) update(control); });
  document.addEventListener('focusout', event => { const control = controlAt(event); if (control) requestAnimationFrame(() => update(control)); });
  document.addEventListener('click', event => {
    const control = controlAt(event);
    if (!control || unavailable(control)) return;
    // Actual state is owned by the existing app. Read it after its handler.
    queueMicrotask(() => update(control, event.detail === 0));
  });
  document.addEventListener('keydown', event => {
    const control = controlAt(event), group = control?.closest('.gx-tabs');
    if (!group || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    const options = [...group.querySelectorAll('.gx-tab')].filter(option => !unavailable(option));
    const at = options.indexOf(control); if (at < 0) return;
    const direction = getComputedStyle(group).direction === 'rtl' ? -1 : 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 :
      (at + (event.key === 'ArrowRight' ? direction : -direction) + options.length) % options.length;
    event.preventDefault(); options[next].focus(); options[next].click();
  });
  const observer = new MutationObserver(changes => {
    let added = false;
    for (const change of changes) {
      if (change.type === 'childList') added = true;
      else if (records.has(change.target)) update(change.target);
    }
    if (added) scheduleScan();
  });
  observer.observe(document.body, {subtree: true, childList: true, attributes: true,
    attributeFilter: ['aria-pressed','aria-selected','disabled']});
  const settle = () => {
    hovered = pressed = null;
    document.querySelectorAll(groupSelector).forEach(group => updateGroup(group, true));
    for (const [control] of records) if (!groupFor(control)) update(control, true);
  };
  reduce.addEventListener('change', settle);
  addEventListener('resize', settle, {passive: true});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = last = 0; settle(); }
  });
  scan();
})();
