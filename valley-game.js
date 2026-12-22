/* An original, small valley: no currency, penalties, or network dependency. */
(() => {
  'use strict';
  const KEY = 'ff-valley-game-v1';
  const GROW_MS = 52000, BITE_WINDOW_MS = 6000;
  const FISH = [
    {id: 'creek-trout', name: '溪鳟'},
    {id: 'silver-dace', name: '银鲦'},
    {id: 'green-carp', name: '青鲫'}
  ];
  const LETTERS = [
    {
      id: 'bridge', sender: '桥边巡路人 · 阿禾', title: '溪桥的一锅热汤',
      body: '今天换好了溪桥最后一块木板。傍晚想请帮忙的邻居喝一碗热汤，还缺一尾鱼和一篮白萝卜。你若路过码头和菜园，能帮我带来吗？桥头的邮路灯也等着重新亮起。',
      needs: {fish: 1, vegetables: 1},
      reply: '汤已经煮开了，邻居们围着桥栏说起旧事。我们点亮了桥头那盏灯，光落在刚换好的木板上。下次你经过，不必摸黑找路。——阿禾'
    },
    {
      id: 'forest', sender: '半山守林员 · 青岚', title: '把晚饭送进雾里',
      body: '这几天半山起雾，我和同伴留下来修整雨后的林间小路。若能收到两尾鱼和一篮白萝卜，今晚就能围着炉子好好吃顿饭。我们会把林口的邮路灯擦亮，让送信的人认得方向。',
      needs: {fish: 2, vegetables: 1},
      reply: '你的篮子到了，叶子上还沾着菜园的泥。晚饭后，我们擦净灯罩，点亮了林口的灯。雾仍在树间走，路已经看得清了。——青岚'
    },
    {
      id: 'summit', sender: '山顶观星员 · 林榆', title: '最后一段亮着的路',
      body: '今夜山顶也许会放晴。我邀请了山谷里的孩子来看星星，打算用一尾鱼和两篮白萝卜做一顿夜饭。收到以后，我会点亮山顶的邮路灯。你可以登塔看看，山路会怎样把我们的窗户连起来。',
      needs: {fish: 1, vegetables: 2},
      reply: '孩子们先看见了山路上的三盏灯，然后才抬头找星星。有人说，山谷像收到了一封很长的回信。谢谢你把晚饭和光送上来。塔一直开着，欢迎再来。——林榆'
    }
  ];
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const count = value => Number.isInteger(value) && value >= 0 ? Math.min(value, 999999) : 0;
  const fresh = () => ({version: 1, seeds: 3, vegetables: 0,
    fish: Object.fromEntries(FISH.map(fish => [fish.id, 0])),
    plots: [null, null, null], fishing: null, delivered: 0,
    totalCaught: 0, totalHarvested: 0, lastCatch: null});

  class ValleyGame {
    constructor({onChange, onEvent, storage, now, random, autoTick = true} = {}) {
      this._onChange = typeof onChange === 'function' ? onChange : null;
      this._onEvent = typeof onEvent === 'function' ? onEvent : null;
      this._now = typeof now === 'function' ? now : Date.now;
      this._random = typeof random === 'function' ? random : Math.random;
      this._disposed = false;
      this._autoTick = autoTick;
      this._timer = null;
      this._storage = null;
      this.notice = '';
      try { this._storage = storage === undefined ? window.localStorage : storage; } catch {}
      this.storageAvailable = !!(this._storage && typeof this._storage.getItem === 'function' && typeof this._storage.setItem === 'function');
      if (!this.storageAvailable) this._storage = null;
      this._state = fresh();
      this._restore();
      const initial = this.snapshot();
      this._signature = this._viewKey(initial);
      this._observed = initial;
      this._visibility = () => {
        this._stopTimer();
        if (!document.hidden) { this.tick(); this._startTimer(); }
      };
      this._storageEvent = event => {
        if (this._disposed || !this._storage || event.key !== KEY ||
            (event.storageArea && event.storageArea !== this._storage)) return;
        // A different open tab may have harvested or delivered a letter.
        this._restore();
        this.tick();
      };
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this._visibility);
      window.addEventListener?.('storage', this._storageEvent);
      this._startTimer();
    }
    _time() {
      let value;
      try { value = this._now(); } catch {}
      return Number.isFinite(value) && value >= 0 ? value : Date.now();
    }
    _roll() {
      let value;
      try { value = this._random(); } catch {}
      return Number.isFinite(value) ? clamp(value, 0, .999999999) : Math.random();
    }
    _storageFailed() {
      this._storage = null;
      this.storageAvailable = false;
      this.notice = '当前浏览器不能保存进度，离开页面前仍可完成这次山谷之旅。';
    }
    _decode(raw) {
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.plots) || parsed.plots.length !== 3) throw new Error('Invalid valley save');
      const state = fresh(), now = this._time();
      state.seeds = count(parsed.seeds);
      state.vegetables = count(parsed.vegetables);
      for (const fish of FISH) state.fish[fish.id] = count(parsed.fish?.[fish.id]);
      state.delivered = clamp(count(parsed.delivered), 0, LETTERS.length);
      state.totalCaught = count(parsed.totalCaught);
      state.totalHarvested = count(parsed.totalHarvested);
      state.lastCatch = FISH.some(fish => fish.id === parsed.lastCatch) ? parsed.lastCatch : null;
      state.plots = parsed.plots.map(plantedAt => Number.isFinite(plantedAt) && plantedAt >= 0 && plantedAt <= now + GROW_MS ? plantedAt : null);
      const cast = parsed.fishing;
      if (cast && [cast.castAt, cast.biteAt, cast.escapeAt].every(value => Number.isFinite(value) && value >= 0) &&
          cast.castAt <= now + 1000 && cast.biteAt - cast.castAt >= 4500 && cast.biteAt - cast.castAt <= 8000 &&
          cast.escapeAt - cast.biteAt === BITE_WINDOW_MS && FISH.some(fish => fish.id === cast.fishId)) {
        state.fishing = {castAt: cast.castAt, biteAt: cast.biteAt, escapeAt: cast.escapeAt, fishId: cast.fishId};
      }
      // A damaged inventory must never leave an empty garden without seeds.
      if (!state.seeds && state.plots.every(plot => plot === null)) state.seeds = 3;
      return state;
    }
    _restore() {
      if (!this._storage) { this._storageFailed(); return; }
      let raw;
      try { raw = this._storage.getItem(KEY); }
      catch { this._storageFailed(); return; }
      if (raw === null) { this._state = fresh(); return; }
      try { this._state = this._decode(raw); }
      catch {
        this._state = fresh();
        this.notice = '旧进度没能读出来，邮局为你留好了三包新的种子。';
        this._save();
      }
    }
    _save() {
      if (!this._storage) return;
      try { this._storage.setItem(KEY, JSON.stringify(this._state)); }
      catch { this._storageFailed(); }
    }
    _startTimer() {
      if (!this._autoTick || this._disposed || this._timer !== null ||
          (typeof document !== 'undefined' && document.hidden)) return;
      this._timer = setInterval(() => this.tick(), 500);
    }
    _stopTimer() {
      if (this._timer !== null) clearInterval(this._timer);
      this._timer = null;
    }
    _event(event) {
      try { this._onEvent?.(event); } catch (error) { console.warn('Valley event callback:', error); }
    }
    _result(ok, code, message, extra = {}) {
      const result = {ok, code, message, ...extra};
      this._event({type: code, ...result});
      return result;
    }
    _commit(code, message, extra) {
      this._save();
      this.tick();
      return this._result(true, code, message, extra);
    }
    _closed() { return this._result(false, 'disposed', '这次山谷之旅已经结束。'); }
    _viewKey(view) {
      return JSON.stringify([view.inventory, view.fishing.status,
        Math.ceil(view.fishing.waitMs / 1000), Math.ceil(view.fishing.remainingMs / 1000),
        view.plots.map(plot => [plot.stage, Math.floor(plot.progress * 100)]),
        view.deliveredCount, view.storageAvailable, view.notice]);
    }
    snapshot() {
      const now = this._time(), state = this._state;
      const fish = FISH.map(item => ({...item, count: state.fish[item.id]}));
      const fishTotal = fish.reduce((sum, item) => sum + item.count, 0);
      const inventory = {seeds: state.seeds, vegetables: state.vegetables, vegetableName: '白萝卜', fish, fishTotal};
      const cast = state.fishing;
      const status = !cast ? 'idle' : now < cast.biteAt ? 'waiting' : now < cast.escapeAt ? 'biting' : 'missed';
      const fishing = {status, waitMs: status === 'waiting' ? cast.biteAt - now : 0,
        remainingMs: status === 'biting' ? cast.escapeAt - now : 0,
        canCast: status === 'idle' || status === 'missed', canReel: status === 'biting'};
      const plots = state.plots.map((plantedAt, index) => {
        const age = plantedAt === null ? 0 : Math.max(0, now - plantedAt);
        const stage = plantedAt === null ? 'empty' : age >= GROW_MS ? 'ripe' : age >= 20000 ? 'growing' : age >= 8000 ? 'sprout' : 'seed';
        return {index, stage, plantedAt, readyAt: plantedAt === null ? null : plantedAt + GROW_MS,
          progress: plantedAt === null ? 0 : clamp(age / GROW_MS, 0, 1),
          remainingMs: plantedAt === null ? 0 : Math.max(0, GROW_MS - age),
          canPlant: stage === 'empty' && state.seeds > 0, canHarvest: stage === 'ripe'};
      });
      const letters = LETTERS.map((letter, index) => ({...letter, needs: {...letter.needs}, index,
        delivered: index < state.delivered, reply: index < state.delivered ? letter.reply : null,
        canDeliver: index === state.delivered && fishTotal >= letter.needs.fish && state.vegetables >= letter.needs.vegetables}));
      return {now, inventory, fishing, plots, letters, nextLetter: letters[state.delivered] || null,
        deliveredCount: state.delivered, lights: LETTERS.map((_, index) => index < state.delivered),
        completed: state.delivered === LETTERS.length, storageAvailable: this.storageAvailable, notice: this.notice,
        lastCatch: FISH.find(fish => fish.id === state.lastCatch)?.name || null,
        totals: {caught: state.totalCaught, harvested: state.totalHarvested}};
    }
    tick() {
      if (this._disposed) return this.snapshot();
      const view = this.snapshot(), previous = this._observed;
      this._observed = view;
      const events = [];
      if (view.fishing.status === 'biting' && previous?.fishing.status !== 'biting') events.push({type: 'bite', message: '浮漂动了，轻轻收竿！'});
      if (view.fishing.status === 'missed' && previous?.fishing.status !== 'missed') events.push({type: 'missed', message: '鱼儿游回了水里。没关系，可以再抛一竿。'});
      for (const plot of view.plots) if (plot.stage === 'ripe' && previous?.plots[plot.index].stage !== 'ripe') events.push({type: 'ripe', plot: plot.index, message: `第 ${plot.index + 1} 块菜畦的白萝卜可以收了。`});
      const signature = this._viewKey(view);
      if (signature !== this._signature) {
        this._signature = signature;
        try { this._onChange?.(view); } catch (error) { console.warn('Valley change callback:', error); }
      }
      for (const event of events) this._event(event);
      return view;
    }
    cast() {
      if (this._disposed) return this._closed();
      if (!this.snapshot().fishing.canCast) return this._result(false, 'line-busy', '鱼线已经在水里了，留意浮漂就好。');
      const now = this._time(), wait = 4500 + Math.floor(this._roll() * 3501), pick = this._roll();
      const fish = FISH[pick < .45 ? 0 : pick < .8 ? 1 : 2];
      this._state.fishing = {castAt: now, biteAt: now + wait, escapeAt: now + wait + BITE_WINDOW_MS, fishId: fish.id};
      return this._commit('cast', '鱼线落进了溪水里，等浮漂动起来。');
    }
    reel() {
      if (this._disposed) return this._closed();
      const status = this.snapshot().fishing.status;
      if (status === 'idle') return this._result(false, 'no-line', '先在码头抛一竿吧。');
      if (status === 'waiting') return this._result(false, 'too-early', '水面还很安静，再等一小会儿。');
      if (status === 'missed') {
        this._state.fishing = null;
        this._save(); this.tick();
        return this._result(false, 'missed', '鱼儿已经游走了，重新抛竿就好。');
      }
      const fish = FISH.find(item => item.id === this._state.fishing.fishId);
      this._state.fish[fish.id]++;
      this._state.totalCaught++;
      this._state.lastCatch = fish.id;
      this._state.fishing = null;
      return this._commit('caught', `钓到了一尾${fish.name}，先放进鱼篓里。`, {fish: {...fish}});
    }
    plant(index) {
      if (this._disposed) return this._closed();
      if (!Number.isInteger(index) || index < 0 || index >= 3) return this._result(false, 'invalid-plot', '请选择三块菜畦中的一块。');
      if (this._state.plots[index] !== null) return this._result(false, 'plot-busy', '这里已经种下白萝卜，等它慢慢长大。');
      if (!this._state.seeds) return this._result(false, 'no-seeds', '现有菜畦收成时，会留下新的种子。');
      this._state.seeds--;
      this._state.plots[index] = this._time();
      return this._commit('planted', `第 ${index + 1} 块菜畦种好了。可以去别处走走，萝卜会继续长。`, {plot: index});
    }
    harvest(index) {
      if (this._disposed) return this._closed();
      if (!Number.isInteger(index) || index < 0 || index >= 3) return this._result(false, 'invalid-plot', '请选择三块菜畦中的一块。');
      const plot = this.snapshot().plots[index];
      if (plot.stage === 'empty') return this._result(false, 'empty-plot', '这块菜畦还空着，可以种下白萝卜。');
      if (!plot.canHarvest) return this._result(false, 'still-growing', '萝卜还在长，叶子舒展开后再来看看。');
      this._state.plots[index] = null;
      this._state.vegetables++;
      this._state.seeds += 2;
      this._state.totalHarvested++;
      return this._commit('harvested', '收好一篮白萝卜，也留下了两包种子。', {plot: index, vegetables: 1, seeds: 2});
    }
    deliver() {
      if (this._disposed) return this._closed();
      const letter = this.snapshot().nextLetter;
      if (!letter) return this._result(false, 'all-delivered', '三封回信都到了。可以登塔看灯，也可以继续在山谷里住一会儿。');
      if (!letter.canDeliver) return this._result(false, 'missing-supplies', `这封信还需要凑齐 ${letter.needs.fish} 尾鱼和 ${letter.needs.vegetables} 篮白萝卜。`, {needs: {...letter.needs}});
      let remaining = letter.needs.fish;
      for (const fish of FISH) { const used = Math.min(remaining, this._state.fish[fish.id]); this._state.fish[fish.id] -= used; remaining -= used; }
      this._state.vegetables -= letter.needs.vegetables;
      this._state.delivered++;
      return this._commit('delivered', `物资送到了，第 ${this._state.delivered} 盏邮路灯亮起来了。回信已放进你的信箱。`,
        {letterId: letter.id, light: letter.index, reply: LETTERS[letter.index].reply, completed: this._state.delivered === LETTERS.length});
    }
    dispose() {
      if (this._disposed) return;
      this._disposed = true;
      this._stopTimer();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._visibility);
      window.removeEventListener?.('storage', this._storageEvent);
      this._onChange = this._onEvent = null;
    }
  }
  ValleyGame.storageKey = KEY;
  ValleyGame.growMs = GROW_MS;
  window.ValleyGame = ValleyGame;
})();
