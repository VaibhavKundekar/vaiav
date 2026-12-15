/* VAIAV UI components and the game shell (intro -> play -> results) */
(function () {
  'use strict';
  var V = window.VAIAV, h = V.util.h, clamp = V.util.clamp, fmt = V.util.fmt;

  function countUp(el, to, dec, ms) {
    var t0 = performance.now(); ms = ms || 800;
    (function frame(now) {
      var p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      if (p < 1) { el.textContent = (to * e).toFixed(dec); requestAnimationFrame(frame); }
      else el.textContent = to.toFixed(dec);
    })(t0);
  }

  function fmtScore(game, v) {
    var n = game.decimals != null ? Number(v).toFixed(game.decimals) : fmt(v);
    return n + (game.suffix != null ? game.suffix : ' / ' + game.max);
  }

  V.ui = {
    countUp: countUp,
    fmtScore: fmtScore,
    button: function (label, cls, onClick) {
      return h('button', { type: 'button', class: 'btn ' + (cls || ''), text: label, onclick: onClick });
    },
    statBox: function (value, label) { return h('div', { class: 'stat' }, h('b', { text: value }), h('span', { text: label })); },
    gameCard: function (g, i) {
      return h('a', { class: 'game-card', href: '#/play/' + g.id, 'aria-label': 'Play ' + g.name },
        h('span', { class: 'gc-num', text: '0' + (i + 1) }),
        h('h3', { text: g.name }),
        h('p', { text: g.short }),
        h('span', { class: 'gc-meta', text: g.meta.join(' · ') }),
        h('span', { class: 'btn primary', text: 'Play' }));
    }
  };

  function resultMessage(ratio) {
    if (ratio >= 0.95) return 'Flawless. Elite eyes and memory.';
    if (ratio >= 0.8) return 'Excellent. Very sharp.';
    if (ratio >= 0.6) return 'Great job. Getting good at this.';
    if (ratio >= 0.4) return 'Nice try. Practice helps.';
    return 'Good start. Play again and beat it.';
  }

  V.mountGame = function (game, root, goHome) {
    var run = null;

    function stopRun() {
      if (!run) return;
      run.dead = true;
      run.cleanups.forEach(function (f) { try { f(); } catch (e) {} });
      run.cleanups = []; run = null;
    }

    function showIntro() {
      stopRun();
      var i = game.intro;
      root.replaceChildren(h('section', { class: 'game-wrap fade-in' }, h('div', { class: 'card intro' },
        h('h2', { text: game.name }),
        h('p', { class: 'lead', text: i.objective }),
        h('ul', null, i.rules.map(function (r) { return h('li', { text: r }); })),
        h('div', { class: 'scoring' }, i.scoring.map(function (r) { return h('span', { text: r }); })),
        h('div', { class: 'actions' },
          V.ui.button('Start Game', 'primary', startGame),
          V.ui.button('Back', '', goHome)))));
    }

    function startGame() {
      stopRun();
      var r = run = { dead: false, cleanups: [] };
      var lv = h('span', { class: 'lv' }), sc = h('span', { class: 'sc', text: 'Score 0' }), tm = h('span', { class: 'tm' });
      var lives = h('span', { class: 'lives', 'aria-live': 'polite' });
      tm.hidden = true; lives.hidden = true;
      var barSpan = h('span');
      var prog = h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, barSpan);
      var tSpan = h('span');
      var tbar = h('div', { class: 'timer-bar', 'aria-hidden': 'true' }, tSpan);
      tbar.hidden = true;
      var stage = h('div', { class: 'card stage' });

      // Smooth enter animation every time the stage content changes
      var nativeReplace = stage.replaceChildren.bind(stage);
      stage.replaceChildren = function () {
        nativeReplace.apply(null, arguments);
        stage.classList.remove('enter'); void stage.offsetWidth; stage.classList.add('enter');
      };

      root.replaceChildren(h('section', { class: 'game-wrap fade-in' },
        h('div', { class: 'hud' }, lv, lives, sc, tm,
          V.ui.button('Quit', 'small', function () { if (window.confirm('Quit this game?')) showIntro(); })),
        prog, tbar, stage));

      var ctx = {
        stage: stage,
        get dead() { return r.dead; },
        cleanup: function (f) { r.cleanups.push(f); },
        setLevel: function (label, done, total) {
          lv.textContent = label;
          var p = Math.round(clamp(done / total, 0, 1) * 100);
          barSpan.style.width = p + '%'; prog.setAttribute('aria-valuenow', String(p));
        },
        setScore: function (v, label) { sc.textContent = 'Score ' + (label != null ? label : fmt(v)); },
        setLives: function (n, total) {
          lives.hidden = false;
          var s = '';
          for (var i = 0; i < total; i++) s += i < n ? '\u2665' : '\u2661';
          lives.textContent = s;
          lives.setAttribute('aria-label', n + ' of ' + total + ' lives left');
          lives.classList.remove('hit'); void lives.offsetWidth; if (n < total) lives.classList.add('hit');
        },
        setTimer: function (left, frac) {
          tm.hidden = false; tbar.hidden = false;
          tm.textContent = Math.ceil(left) + 's';
          tSpan.style.width = (clamp(frac, 0, 1) * 100) + '%';
        },
        hideTimer: function () { tm.hidden = true; tbar.hidden = true; },
        countdown: function (sec, onTick) {
          return new Promise(function (res) {
            var t0 = performance.now();
            function tick() {
              var left = Math.max(0, sec - (performance.now() - t0) / 1000);
              onTick(left, left / sec);
              if (left <= 0) { clearInterval(iv); res(); }
            }
            var iv = setInterval(tick, 100);
            r.cleanups.push(function () { clearInterval(iv); });
            tick();
          });
        },
        sleep: function (ms) {
          return new Promise(function (res) {
            var t = setTimeout(res, ms);
            r.cleanups.push(function () { clearTimeout(t); });
          });
        },
        waitClick: function (el) {
          return new Promise(function (res) { el.addEventListener('click', function () { res(); }, { once: true }); });
        },
        onKey: function (fn) {
          document.addEventListener('keydown', fn);
          var off = function () { document.removeEventListener('keydown', fn); };
          r.cleanups.push(off);
          return off;
        },
        finish: function (res) { if (!r.dead) showResults(res); }
      };
      game.run(ctx).catch(function (e) { console.error(e); });
    }

    function showResults(res) {
      stopRun();
      var rec = V.stats.record(res.variant ? game.id + ':' + res.variant : game.id, res.score, game.max, !!game.lowerIsBetter);
      var scoreNum = h('span', { text: '0' });
      var dec = game.decimals != null ? game.decimals : (Number.isInteger(res.score) ? 0 : 2);
      V.ui.countUp(scoreNum, res.score, dec);
      var boxes = res.boxes || [[Math.round(res.accuracy * 100) + '%', 'Accuracy'], [res.completed + '/' + res.total, res.unit || 'Completed']];
      root.replaceChildren(h('section', { class: 'game-wrap fade-in', 'aria-live': 'polite' }, h('div', { class: 'card results' },
        rec.isNew ? h('span', { class: 'new-best', text: 'New personal best' }) : null,
        h('h2', { text: res.title || game.name }),
        h('div', { class: 'score' }, scoreNum, h('small', { text: game.suffix != null ? game.suffix : ' / ' + game.max })),
        h('p', { class: 'lead', text: res.message || resultMessage(res.score / game.max) }),
        h('div', { class: 'stat-grid' },
          boxes.map(function (b) { return V.ui.statBox(b[0], b[1]); }),
          V.ui.statBox(fmtScore(game, rec.best).replace(/ \/ \d+$/, ''), 'Best')),
        res.details || null,
        h('div', { class: 'actions' },
          V.ui.button('Play Again', 'primary', startGame),
          V.ui.button('Back to Games', '', goHome)))));
      window.scrollTo(0, 0);
    }

    showIntro();
    return stopRun;
  };
})();
