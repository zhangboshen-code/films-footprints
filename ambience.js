(() => {
  // The encoded track is normalized to -24 LUFS, including on devices that
  // ignore programmatic volume. A real play() result drives the visible state.
  window.createStudioAmbience = function createStudioAmbience(onChange) {
    const audio = document.createElement('audio');
    audio.id = 'studio-bgm';
    audio.src = 'assets/audio/scared-2-be-lonely.mp3?v=5';
    audio.preload = 'none';
    audio.loop = true;
    audio.hidden = true;
    const level = .85;
    audio.volume = level;
    document.body.append(audio);
    let wanted = false, active = true, status = 'muted', request = 0, fadeFrame = 0;

    function notify() {
      audio.dataset.playback = status;
      onChange?.({status, wanted, playing: status === 'playing'});
    }
    function cancelFade() { cancelAnimationFrame(fadeFrame); fadeFrame = 0; }
    function fadeTo(value, milliseconds, done) {
      cancelFade();
      const from = audio.volume, start = performance.now();
      function step(now) {
        const t = Math.min(1, (now - start) / milliseconds);
        audio.volume = Math.max(0, Math.min(level, from + (value - from) * t));
        if (t < 1) fadeFrame = requestAnimationFrame(step);
        else { fadeFrame = 0; done?.(); }
      }
      fadeFrame = requestAnimationFrame(step);
    }
    async function start() {
      if (!wanted || !active) return false;
      if (status === 'playing' || status === 'starting') return status === 'playing';
      const token = ++request;
      cancelFade();
      audio.volume = audio.currentTime > 0 ? .01 : level;
      status = 'starting'; notify();
      try {
        await audio.play();
        if (token !== request) {
          if (!wanted || !active) audio.pause();
          return false;
        }
        status = 'playing'; notify();
        fadeTo(level, 800);
        return true;
      } catch (error) {
        if (token !== request) return false;
        audio.pause();
        status = error.name === 'NotAllowedError' ? 'blocked' : 'error';
        notify();
        return false;
      }
    }
    return {
      get status() { return status; },
      get wanted() { return wanted; },
      start,
      setEnabled(value) {
        wanted = value;
        if (wanted) {
          if (active) return start();
          status = 'paused'; notify();
        } else {
          ++request; cancelFade(); audio.pause(); audio.volume = level;
          status = 'muted'; notify();
        }
        return Promise.resolve(false);
      },
      setActive(value) {
        if (active === value) return;
        active = value;
        if (active) { if (wanted) start(); }
        else {
          ++request;
          status = wanted ? 'paused' : 'muted'; notify();
          if (document.hidden || audio.paused) { cancelFade(); audio.pause(); }
          else fadeTo(0, 240, () => audio.pause());
        }
      }
    };
  };
})();
