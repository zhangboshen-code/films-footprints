(() => {
  'use strict';
  const SEEN_KEY = 'ff-intro-seen';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const frame = document.querySelector('#composition');
  const workspace = document.querySelector('#workspace');
  const replayButton = document.querySelector('#intro-replay');
  let booted = false;
  let active = false;
  let current = null;
  let seenInMemory = false;
  let readyUsed = false;
  let revealTimer;
  let resolveReady;
  let ready = new Promise(resolve => { resolveReady = resolve; });

  function hasSeen() {
    try { return seenInMemory || localStorage.getItem(SEEN_KEY) === '1'; }
    catch { return seenInMemory; }
  }
  function remember() {
    seenInMemory = true;
    try { localStorage.setItem(SEEN_KEY, '1'); } catch {}
  }
  function releaseBootstrap() {
    clearTimeout(window.__studioIntroGuard);
    document.documentElement.classList.remove('intro-candidate');
  }
  function announce(value, reason) {
    active = value;
    window.dispatchEvent(new CustomEvent('studio:introchange', {detail: {active: value, reason}}));
  }
  function updateReplay() {
    if (!replayButton) return;
    replayButton.hidden = false;
    replayButton.disabled = motion.matches;
    replayButton.title = motion.matches ? '已跟随系统减少动态设置' : '重新观看 3 秒开场';
    replayButton.setAttribute('aria-label', '重新观看工作室开场');
  }
  function settleWithoutMedia(reason) {
    releaseBootstrap();
    document.body.classList.remove('intro-running', 'intro-returning');
    announce(false, reason);
    updateReplay();
    readyUsed = true;
    resolveReady(reason);
    return ready;
  }
  function makeRun(kind) {
    current?.removeNow?.();
    clearTimeout(revealTimer);
    document.body.classList.remove('intro-revealing');
    // Keep the initial promise valid for callers waiting before studio:ready.
    if (readyUsed) ready = new Promise(resolve => { resolveReady = resolve; });
    readyUsed = true;
    const run = {
      kind, done: false, timers: [], events: new AbortController(),
      opener: document.activeElement, wasInert: Boolean(workspace?.inert),
      resolve: resolveReady
    };
    current = run;
    const later = (callback, milliseconds) => {
      const id = setTimeout(callback, milliseconds);
      run.timers.push(id);
      return id;
    };
    run.later = later;
    run.listen = (target, event, callback) =>
      target.addEventListener(event, callback, {signal: run.events.signal});
    if (workspace) workspace.inert = true;
    // Tell the scene to reset its pan/lighting before the video is mounted.
    announce(true, kind);
    return run;
  }
  function finish(reason = 'skipped', immediate = false) {
    const run = current;
    if (!run || run.done) {
      if (!run) { booted = true; settleWithoutMedia(reason); }
      return ready;
    }
    run.done = true;
    run.timers.forEach(clearTimeout);
    run.events.abort();
    run.video?.pause();
    run.controls?.remove();
    releaseBootstrap();
    if (workspace) workspace.inert = run.wasInert;
    document.body.classList.remove('intro-running', 'intro-returning');
    if (run.kind !== 'returning' && !immediate && !motion.matches && !document.hidden) {
      document.body.classList.add('intro-revealing');
      revealTimer = setTimeout(() => document.body.classList.remove('intro-revealing'), 350);
    }
    if (run.kind !== 'returning') remember();
    // This is synchronous for Skip, preserving its user gesture for audio.
    announce(false, reason);
    updateReplay();
    if (run.opener instanceof HTMLElement && run.opener.isConnected &&
        run.opener !== document.body && !document.querySelector('dialog[open]')) {
      run.opener.focus({preventScroll: true});
    }
    run.removeNow = () => {
      clearTimeout(run.fadeTimer);
      if (run.video) {
        run.video.removeAttribute('src');
        run.video.load();
      }
      run.media?.remove();
      if (current === run) current = null;
      run.resolve(reason);
    };
    if (run.media && !immediate && !motion.matches && !document.hidden) {
      run.media.classList.add('is-leaving');
      run.fadeTimer = setTimeout(run.removeNow, 280);
    } else {
      run.removeNow();
    }
    return ready;
  }
  function startVideo(kind) {
    if (active) return ready;
    if (!frame || motion.matches || document.hidden || location.hash ||
        document.querySelector('dialog[open]')) return settleWithoutMedia('direct-entry');
    const run = makeRun(kind);
    // Install the escape hatch before adding any layer that hides the workspace.
    run.later(() => finish('timeout', true), 6000);
    document.body.classList.add('intro-running');

    const media = document.createElement('div');
    media.id = 'studio-intro-media';
    media.setAttribute('aria-hidden', 'true');
    const poster = new Image();
    poster.alt = '';
    poster.src = 'assets/intro-poster.webp?v=51';
    poster.draggable = false;
    const video = document.createElement('video');
    video.id = 'studio-intro-video';
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.disablePictureInPicture = true;
    video.tabIndex = -1;
    video.setAttribute('aria-hidden', 'true');
    media.append(poster, video);
    frame.append(media);
    run.media = media;
    run.video = video;

    const controls = document.createElement('div');
    controls.id = 'studio-intro-controls';
    controls.setAttribute('role', 'dialog');
    controls.setAttribute('aria-modal', 'true');
    controls.setAttribute('aria-label', '3 秒工作室开场');
    const skip = document.createElement('button');
    skip.id = 'intro-skip';
    skip.type = 'button';
    skip.textContent = '跳过开场';
    controls.append(skip);
    document.body.append(controls);
    run.controls = controls;
    skip.focus({preventScroll: true});
    run.listen(skip, 'click', event => {
      event.stopPropagation();
      finish('skipped');
    });
    run.listen(document, 'keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        finish('escape');
      } else if (event.key === 'Tab') {
        event.preventDefault();
        skip.focus({preventScroll: true});
      }
    });

    let started = false;
    let stallTimer;
    const startupTimer = run.later(() => finish('slow-start', true), 1400);
    run.listen(video, 'playing', () => {
      clearTimeout(startupTimer);
      clearTimeout(stallTimer);
      media.classList.add('is-playing');
      if (!started) {
        started = true;
        run.later(() => finish('completed'), 3400);
      }
    });
    run.listen(video, 'waiting', () => {
      if (!started) return;
      clearTimeout(stallTimer);
      stallTimer = run.later(() => finish('stalled', true), 1300);
    });
    run.listen(video, 'ended', () => finish('ended'));
    run.listen(video, 'error', () => finish('media-error', true));
    releaseBootstrap();
    video.src = 'assets/intro-studio.mp4?v=51';
    video.play().catch(() => {
      if (!run.done) finish('playback-unavailable', true);
    });
    return ready;
  }
  function returningFade() {
    const run = makeRun('returning');
    releaseBootstrap();
    document.body.classList.add('intro-returning');
    run.later(() => finish('returning'), 350);
    return ready;
  }
  function boot() {
    if (booted) return;
    booted = true;
    updateReplay();
    if (window.__studioIntroExpired || !frame || motion.matches ||
        document.hidden || location.hash || document.querySelector('dialog[open]')) {
      settleWithoutMedia('direct-entry');
    } else if (hasSeen()) {
      // A delayed script must not fade out an already-used page.
      const alreadyPainted = document.readyState === 'complete' &&
        performance.getEntriesByType('paint').length > 0;
      if (alreadyPainted) settleWithoutMedia('returning');
      else returningFade();
    } else {
      startVideo('first-visit');
    }
  }
  window.StudioIntro = {
    get active() { return active; },
    get ready() { return ready; },
    finish,
    replay() {
      if (active) return ready;
      return startVideo('replay');
    }
  };
  if (replayButton) replayButton.addEventListener('click', () => window.StudioIntro.replay());
  motion.addEventListener('change', () => {
    updateReplay();
    if (motion.matches && active) finish('reduced-motion', true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active) finish('background', true);
  });
  window.addEventListener('hashchange', () => {
    if (location.hash && active) finish('deep-link', true);
  });
  window.addEventListener('pagehide', () => {
    if (active) finish('page-hidden', true);
  });
  window.addEventListener('studio:ready', boot, {once: true});
  if (window.studioReady) boot();
  else setTimeout(boot, 500);
})();
