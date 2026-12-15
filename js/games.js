/* VAIAV games. Everything runs in the browser; nothing is sent to a server. */
(function () {
  'use strict';
  var V = window.VAIAV;
  var h = V.util.h, rand = V.util.rand, shuffle = V.util.shuffle, fmt = V.util.fmt;
  var C = V.color;

  var CONFIG = {
    // Game 2: shape per level, 'circle' or 'square'. Change this to mix shapes.
    shapeForLevel: function (level) { return 'circle'; },
    hexObserveSeconds: 5,      // Game 1: fixed memorize time every round
    numberMemorizeSeconds: 5   // Game 5: fixed memorize time every level
  };

  function hexToRgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function lum(rgb) { return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255; }
  function fgFor(rgb) { return lum(rgb) > 0.6 ? '#111111' : '#ffffff'; }
  function css(rgb) { return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')'; }

  /* ===================== GAME 1: Hexcode Guesser ===================== */
  function contrastRgb(rgb, c) {            // c: 0..100, 50 = neutral
    var f = 0.5 + c / 100;
    return rgb.map(function (v) { return Math.max(0, Math.min(255, Math.round((v - 128) * f + 128))); });
  }

  /* Vertical bar control (value grows upward). Pointer + keyboard accessible. */
  function vbar(label, tag, min, max, init, onChange) {
    var val = init, active = false;
    var thumb = h('div', { class: 'vthumb' });
    var el = h('div', {
      class: 'vbar', role: 'slider', tabindex: '0', 'aria-label': label, 'aria-orientation': 'vertical',
      'aria-valuemin': String(min), 'aria-valuemax': String(max), 'aria-valuenow': String(Math.round(val))
    }, thumb, h('span', { class: 'vtag', text: tag }));
    function paint() {
      var f = (val - min) / (max - min);
      thumb.style.setProperty('top', 'calc(15px + (100% - 30px) * ' + (1 - f) + ')');
      el.setAttribute('aria-valuenow', String(Math.round(val)));
    }
    function set(v) { val = Math.max(min, Math.min(max, v)); paint(); onChange(val); }
    function fromEvent(e) {
      var r = el.getBoundingClientRect();
      var f = 1 - (e.clientY - r.top - 15) / (r.height - 30);
      set(min + Math.max(0, Math.min(1, f)) * (max - min));
    }
    el.addEventListener('pointerdown', function (e) {
      active = true; el.classList.add('active');
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      fromEvent(e);
    });
    el.addEventListener('pointermove', function (e) { if (active) fromEvent(e); });
    function up() { active = false; el.classList.remove('active'); }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('keydown', function (e) {
      var step = (max - min) / 100, k = e.key;
      if (k === 'ArrowUp' || k === 'ArrowRight') set(val + step);
      else if (k === 'ArrowDown' || k === 'ArrowLeft') set(val - step);
      else if (k === 'PageUp') set(val + step * 10);
      else if (k === 'PageDown') set(val - step * 10);
      else return;
      e.preventDefault();
    });
    paint();
    return { el: el, get: function () { return val; }, track: function (bg) { el.style.setProperty('--track', bg); } };
  }

  function adjustView(ctx) {
    return new Promise(function (resolve) {
      var st = { h: 180, s: 50, l: 50, c: 50 };
      var preview = h('div', { class: 'preview' });
      var hexLive = h('div', { class: 'hex-live' });
      var bH = vbar('Hue', 'H', 0, 360, st.h, function (v) { st.h = v; update(); });
      var bS = vbar('Saturation', 'S', 0, 100, st.s, function (v) { st.s = v; update(); });
      var bL = vbar('Lightness', 'L', 0, 100, st.l, function (v) { st.l = v; update(); });
      var bC = vbar('Contrast', 'C', 0, 100, st.c, function (v) { st.c = v; update(); });
      function current() { return contrastRgb(C.hslToRgb(st.h, st.s, st.l), st.c); }
      function update() {
        var rgb = current();
        preview.style.setProperty('--c', css(rgb));
        preview.style.setProperty('--fg', fgFor(rgb));
        hexLive.textContent = C.rgbToHex(rgb);
        var base = C.hslToRgb(st.h, st.s, st.l);
        bH.track('linear-gradient(to top,' + [0, 60, 120, 180, 240, 300, 360].map(function (x) { return 'hsl(' + x + ' 100% 50%)'; }).join(',') + ')');
        bS.track('linear-gradient(to top,hsl(' + st.h + ' 0% ' + st.l + '%),hsl(' + st.h + ' 100% ' + st.l + '%))');
        bL.track('linear-gradient(to top,#000,hsl(' + st.h + ' ' + st.s + '% 50%),#fff)');
        bC.track('linear-gradient(to top,' + css(contrastRgb(base, 0)) + ',' + css(base) + ',' + css(contrastRgb(base, 100)) + ')');
      }
      var submit = h('button', { type: 'button', class: 'btn round light', 'aria-label': 'Submit color', title: 'Submit', text: '✓' });
      submit.addEventListener('click', function () { resolve(current()); });
      preview.append(hexLive, submit);
      update();
      ctx.stage.replaceChildren(h('div', { class: 'adjust' }, h('div', { class: 'bars' }, bH.el, bS.el, bL.el, bC.el), preview));
    });
  }

  var hexGame = {
    id: 'hex', name: 'Hexcode Guesser',
    short: 'Memorize a color for 5 seconds, then recreate it.',
    meta: ['5 rounds', '50 points'], max: 50, decimals: 4,
    intro: {
      objective: 'See a color for 5 seconds. Then rebuild it from memory.',
      rules: [
        '5 rounds, 5 seconds each.',
        'Use the four bars: hue, saturation, lightness, contrast.',
        'The original stays hidden while you build.'
      ],
      scoring: [
        'Scored by Delta E 2000, how different two colors look to the eye.',
        'ΔE 2 or less = 10 · 5 = 8 · 10 = 6 · 20 = 3 · 40+ = 0. Max 50, shown to 4 decimals.'
      ]
    },
    run: function (ctx) { return (async function () {
      ctx.stage.classList.add('bleed');
      var ROUNDS = 5, SECS = CONFIG.hexObserveSeconds, total = 0, rows = [], sumPts = 0;
      for (var r = 0; r < ROUNDS; r++) {
        ctx.setLevel('Round ' + (r + 1) + ' / ' + ROUNDS, r, ROUNDS);
        ctx.setScore(total, total.toFixed(4));
        var tRgb = C.hslToRgb(rand(0, 359), rand(35, 95), rand(25, 75));
        var tHex = C.rgbToHex(tRgb);

        var num = h('div', { class: 'big-count', text: String(SECS) });
        ctx.stage.replaceChildren(h('div', { class: 'observe', style: { '--c': tHex, '--fg': fgFor(tRgb) } },
          h('div', { class: 'count-wrap', 'aria-live': 'off' }, num, h('div', { class: 'count-label', text: 'Seconds to remember' })),
          h('div', { class: 'hex-big', text: tHex })));
        var shown = SECS;
        await ctx.countdown(SECS, function (left) {
          var s = Math.ceil(left);
          if (s !== shown) { shown = s; num.textContent = String(s); num.classList.remove('tick'); void num.offsetWidth; num.classList.add('tick'); }
        });
        if (ctx.dead) return;

        var guess = await adjustView(ctx);
        if (ctx.dead) return;
        var dE = C.deltaE2000(C.rgbToLab(tRgb), C.rgbToLab(guess));
        var pts = C.pointsFromDeltaE(dE);
        total = Math.round((total + pts) * 10000) / 10000;
        sumPts += pts;
        var gHex = C.rgbToHex(guess);
        rows.push({ round: r + 1, target: tHex, guess: gHex, dE: dE, pts: pts });
        ctx.setScore(total, total.toFixed(4));

        var ptsEl = h('b', { text: '0' });
        var next = h('button', { type: 'button', class: 'btn round light', 'aria-label': r === ROUNDS - 1 ? 'See final score' : 'Next round', text: '→' });
        ctx.stage.replaceChildren(h('div', { class: 'split' },
          h('div', { class: 'pane', style: { '--c': tHex, '--fg': fgFor(tRgb) } }, h('span', { class: 'pane-label', text: 'Target' }), h('span', { class: 'pane-hex', text: tHex })),
          h('div', { class: 'pane', style: { '--c': gHex, '--fg': fgFor(guess) } }, h('span', { class: 'pane-label', text: 'Yours' }), h('span', { class: 'pane-hex', text: gHex })),
          h('div', { class: 'score-pill' }, ptsEl, h('small', { text: ' / 10' }), h('span', { text: C.ratingFor(pts) })),
          next));
        V.ui.countUp(ptsEl, pts, 4, 700);
        await ctx.waitClick(next);
        if (ctx.dead) return;
      }
      var details = h('div', { class: 'details table-wrap' }, h('table', null,
        h('thead', null, h('tr', null, ['#', 'Target', 'Yours', 'ΔE', 'Pts'].map(function (t) { return h('th', { text: t }); }))),
        h('tbody', null, rows.map(function (x) {
          return h('tr', null, h('td', { text: String(x.round) }),
            h('td', null, h('span', { class: 'sw', style: { '--c': x.target } }), x.target),
            h('td', null, h('span', { class: 'sw', style: { '--c': x.guess } }), x.guess),
            h('td', { text: x.dE.toFixed(1) }), h('td', { text: x.pts.toFixed(4) }));
        }))));
      ctx.finish({ score: total, accuracy: sumPts / (ROUNDS * 10), completed: ROUNDS, total: ROUNDS, unit: 'Rounds', details: details });
    })(); }
  };

  /* ===================== GAME 2: Color Difference Finder ===================== */
  function gridForLevel(l) { return l <= 3 ? 2 : l <= 7 ? 3 : l <= 10 ? 4 : l <= 15 ? 5 : l === 16 ? 6 : l === 17 ? 7 : 8; } // never above 8x8

  var diffGame = {
    id: 'diff', name: 'Color Difference Finder',
    short: 'Spot the odd shade. 3 lives, 20 levels.',
    meta: ['3 lives', '20 levels', 'up to 8×8'], max: 20,
    intro: {
      objective: 'Tap the shape whose color is slightly different.',
      rules: [
        'You have 3 lives. A wrong tap costs one life and you retry the level.',
        '20 levels. The grid grows from 2×2 to at most 8×8.',
        'The color difference gets smaller every level.'
      ],
      scoring: ['Score = levels cleared. Max 20.']
    },
    run: function (ctx) { return (async function () {
      var LEVELS = 20, LIVES = 3, lives = LIVES, level = 1, cleared = 0, attempts = 0, START = 20, END = 1.2;
      ctx.setLives(lives, LIVES);
      while (level <= LEVELS && lives > 0) {
        ctx.setLevel('Level ' + level + ' / ' + LEVELS, level - 1, LEVELS);
        ctx.setScore(cleared);
        var n = gridForLevel(level), count = n * n, odd = rand(0, count - 1);
        var delta = START * Math.pow(END / START, (level - 1) / (LEVELS - 1));
        var hue = rand(0, 359), sat = rand(45, 85), light = rand(40, 62);
        var oddLight = light + (Math.random() < 0.5 ? -1 : 1) * delta;
        var baseCss = 'hsl(' + hue + ' ' + sat + '% ' + light + '%)';
        var oddCss = 'hsl(' + hue + ' ' + sat + '% ' + oddLight.toFixed(2) + '%)';
        var shape = CONFIG.shapeForLevel(level);
        var cells = [];
        for (var i = 0; i < count; i++) {
          cells.push(h('button', {
            type: 'button', class: 'shape' + (shape === 'square' ? ' square' : ''),
            'aria-label': 'Shape ' + (i + 1) + ' of ' + count, style: { '--c': i === odd ? oddCss : baseCss }
          }));
        }
        var msg = h('p', { class: 'msg', 'aria-live': 'polite' });
        ctx.stage.replaceChildren(
          h('p', { class: 'hint', text: 'Which one is different?' }),
          h('div', { class: 'shape-grid', style: { '--n': n, '--gap': Math.max(4, 16 - n * 1.5) + 'px' } }, cells),
          msg);
        var picked = await new Promise(function (res) {
          cells.forEach(function (c, idx) { c.addEventListener('click', function () { res(idx); }, { once: true }); });
        });
        if (ctx.dead) return;
        attempts++;
        cells.forEach(function (c) { c.disabled = true; c.classList.add('dim'); });
        cells[odd].classList.remove('dim');
        if (picked === odd) {
          cleared++; level++; cells[odd].classList.add('correct');
          msg.textContent = 'Correct'; msg.className = 'msg ok';
        } else {
          lives--; ctx.setLives(lives, LIVES);
          cells[picked].classList.remove('dim'); cells[picked].classList.add('wrong');
          cells[odd].classList.add('reveal');
          msg.textContent = lives > 0 ? 'Not quite. Life lost, try this level again.' : 'Out of lives.';
          msg.className = 'msg bad';
        }
        ctx.setScore(cleared);
        await ctx.sleep(picked === odd ? 850 : 1900);
        if (ctx.dead) return;
      }
      ctx.finish({ score: cleared, accuracy: cleared / attempts, completed: cleared, total: LEVELS, unit: 'Cleared' });
    })(); }
  };

  /* ===================== GAME 3: Color Order Remember ===================== */
  var PALETTE = [
    { name: 'Red', hex: '#ef4444' }, { name: 'Blue', hex: '#3b82f6' }, { name: 'Green', hex: '#22c55e' },
    { name: 'Yellow', hex: '#facc15' }, { name: 'Purple', hex: '#a855f7' }
  ];
  var ORDER_START = 4, ORDER_LEVELS = 15;            // level 1 = 4 circles, +1 every level, up to 18
  function orderSecs(len) { return Math.min(10, len); } // 1 second per circle, capped at 10
  function pickSequence(len) {                          // same color never twice in a row
    var seq = [], prev = -1;
    for (var i = 0; i < len; i++) {
      var k; do { k = rand(0, PALETTE.length - 1); } while (k === prev);
      seq.push(PALETTE[k]); prev = k;
    }
    return seq;
  }

  var orderGame = {
    id: 'order', name: 'Color Order Remember',
    short: 'Memorize a longer color row every level. 3 lives.',
    meta: ['3 lives', '15 levels', '5 colors'], max: ORDER_LEVELS,
    intro: {
      objective: 'Memorize the colors and their order, then rebuild it.',
      rules: [
        '5 fixed colors: red, blue, green, yellow, purple. The same color never appears twice in a row.',
        'Level 1 has 4 circles. Every level adds one more, up to 18.',
        'You see them for 1 second per circle (max 10 seconds).',
        'You have 3 lives. Any mistake costs a life and you retry the level with a new sequence.'
      ],
      scoring: ['Score = levels cleared. Max 15.']
    },
    run: function (ctx) { return (async function () {
      var LEVELS = ORDER_LEVELS, LIVES = 3, lives = LIVES, level = 1, cleared = 0, attempts = 0;
      ctx.setLives(lives, LIVES);
      while (level <= LEVELS && lives > 0) {
        var len = ORDER_START + level - 1, secs = orderSecs(len);
        ctx.setLevel('Level ' + level + ' / ' + LEVELS, level - 1, LEVELS);
        ctx.setScore(cleared);
        var seq = pickSequence(len);
        ctx.stage.replaceChildren(
          h('p', { class: 'hint', text: 'Memorize the order (' + len + ' colors)' }),
          h('div', { class: 'dot-row' }, seq.map(function (c) { return h('div', { class: 'dot', role: 'img', 'aria-label': c.name, style: { '--c': c.hex } }); })));
        await ctx.countdown(secs, function (left, frac) { ctx.setTimer(left, frac); });
        if (ctx.dead) return;
        ctx.hideTimer();

        var answer = [];
        var slots = seq.map(function (_, idx) { return h('div', { class: 'dot empty', text: String(idx + 1) }); });
        var submit = V.ui.button('Submit', 'primary');
        submit.disabled = true;
        function renderSlots(popIdx) {
          slots.forEach(function (el, idx) {
            var a = answer[idx];
            if (a) {
              el.className = 'dot' + (idx === popIdx ? ' pop' : '');
              el.style.setProperty('--c', a.hex); el.textContent = '';
              el.setAttribute('role', 'img'); el.setAttribute('aria-label', 'Slot ' + (idx + 1) + ': ' + a.name);
            } else {
              el.className = 'dot empty'; el.style.removeProperty('--c'); el.textContent = String(idx + 1);
              el.removeAttribute('role'); el.removeAttribute('aria-label');
            }
          });
          submit.disabled = answer.length !== seq.length;
        }
        var palette = h('div', { class: 'palette' }, PALETTE.map(function (c) {
          return h('button', { type: 'button', 'aria-label': c.name, style: { '--c': c.hex }, onclick: function () {
            if (answer.length < seq.length) { answer.push(c); renderSlots(answer.length - 1); }
          } });
        }));
        var undo = V.ui.button('Undo', '', function () { answer.pop(); renderSlots(); });
        ctx.stage.replaceChildren(
          h('div', null, h('p', { class: 'row-label', text: 'Your answer' }), h('div', { class: 'dot-row' }, slots)),
          palette,
          h('div', { class: 'actions' }, undo, submit));
        await ctx.waitClick(submit);
        if (ctx.dead) return;

        attempts++;
        var hits = 0;
        seq.forEach(function (c, idx) { if (answer[idx] && answer[idx].hex === c.hex) hits++; });
        var perfect = hits === seq.length;
        if (perfect) { cleared++; level++; } else { lives--; ctx.setLives(lives, LIVES); }
        ctx.setScore(cleared);
        var over = !perfect && lives === 0, won = perfect && level > LEVELS;
        var next = V.ui.button(over || won ? 'Finish' : perfect ? 'Next level' : 'Try again', 'primary');
        ctx.stage.replaceChildren(
          h('div', { class: 'big-points', text: hits + ' / ' + seq.length }),
          h('p', { class: 'msg ' + (perfect ? 'ok' : 'bad'), text: perfect ? 'Perfect' : over ? 'Out of lives' : 'Life lost' }),
          h('div', null, h('p', { class: 'row-label', text: 'Yours' }),
            h('div', { class: 'dot-row' }, seq.map(function (c, idx) {
              var a = answer[idx], ok = a && a.hex === c.hex;
              return h('div', { class: 'dot ' + (ok ? 'ok' : 'bad'), role: 'img', 'aria-label': (a ? a.name : 'none') + (ok ? ' correct' : ' wrong'), style: { '--c': a ? a.hex : 'transparent' } });
            }))),
          h('div', null, h('p', { class: 'row-label', text: 'Correct' }),
            h('div', { class: 'dot-row' }, seq.map(function (c) { return h('div', { class: 'dot', role: 'img', 'aria-label': c.name, style: { '--c': c.hex } }); }))),
          next);
        await ctx.waitClick(next);
        if (ctx.dead) return;
      }
      ctx.finish({ score: cleared, accuracy: cleared / attempts, completed: cleared, total: LEVELS, unit: 'Cleared' });
    })(); }
  };

  /* ===================== GAME 4: Arrange the Hexcode ===================== */
  // Hand-picked 3-stop gradients: pleasant colors that stay clearly distinct across 42 tiles.
  var GRADIENTS = [
    ['#FFD166', '#EF476F', '#4B2E83'],   // sun to violet
    ['#D8F3A8', '#1FB5A0', '#1E3A8A'],   // lime to teal to navy
    ['#FFE3A3', '#FF7A59', '#8E2DE2'],   // cream to coral to purple
    ['#B8F5E0', '#3FA7F5', '#5B2EBF'],   // mint to sky to indigo
    ['#FFC6D9', '#E6469A', '#2F2A8C'],   // blush to magenta to deep blue
    ['#F6F18A', '#6CCB5F', '#0B6E8A']    // yellow to green to ocean
  ];
  function makeGradient(n, stops) {
    var labs = stops.map(function (s) { return C.rgbToLab(hexToRgb(s)); });
    var segs = labs.length - 1, out = [];
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1) * segs, seg = Math.min(Math.floor(t), segs - 1), k = t - seg;
      var a = labs[seg], b = labs[seg + 1];
      out.push(C.rgbToHex(C.labToRgb([0, 1, 2].map(function (j) { return a[j] + (b[j] - a[j]) * k; }))));
    }
    out[0] = stops[0].toUpperCase(); out[n - 1] = stops[stops.length - 1].toUpperCase();
    return out;
  }
  function staticGrid(list, cols, creditFn) {
    return h('div', { class: 'tile-grid mini', style: { '--cols': cols } }, list.map(function (t, pos) {
      var cls = 'tile';
      if (creditFn) { var c = creditFn(t, pos); cls += c >= 1 ? ' ok' : c > 0 ? ' near' : ' far'; }
      return h('div', { class: cls, style: { '--c': t.hex } });
    }));
  }
  var ARR_LEVELS = [{ rows: 4, cols: 5 }, { rows: 5, cols: 6 }, { rows: 6, cols: 7 }];

  var arrangeGame = {
    id: 'arrange', name: 'Arrange the Hexcode',
    short: 'Drag shuffled tiles into a smooth gradient.',
    meta: ['3 levels', '20 / 30 / 42 tiles'], max: 30,
    intro: {
      objective: 'Rearrange the tiles into a smooth gradient.',
      rules: [
        'Read left to right, top to bottom. First and last tiles are locked.',
        'Drag a tile onto another to swap. Or tap two tiles.',
        '3 levels: 20, 30 and 42 tiles.'
      ],
      scoring: ['Credit per tile for being near its right spot. 10 per level, 30 total.']
    },
    run: function (ctx) { return (async function () {
      var total = 0, perLevel = [], pool = shuffle(GRADIENTS);
      for (var li = 0; li < ARR_LEVELS.length; li++) {
        var rows = ARR_LEVELS[li].rows, cols = ARR_LEVELS[li].cols, N = rows * cols;
        ctx.setLevel('Level ' + (li + 1) + ' / ' + ARR_LEVELS.length, li, ARR_LEVELS.length);
        ctx.setScore(total);
        var stops = pool[li].slice(); if (Math.random() < 0.5) stops.reverse();
        var tiles = makeGradient(N, stops).map(function (hex, idx) { return { hex: hex, idx: idx }; });
        var mid, guard = 0;
        do { mid = shuffle(tiles.slice(1, N - 1)); guard++; }
        while (guard < 20 && mid.every(function (t, k) { return t.idx === k + 1; }));
        var order = [tiles[0]].concat(mid, [tiles[N - 1]]);
        var selected = -1, submitted = false, drag = null;
        var board = h('div', { class: 'tile-grid', style: { '--cols': cols }, role: 'group', 'aria-label': 'Color tiles' });

        function isLocked(pos) { return pos === 0 || pos === N - 1; }
        function render(focusPos, animate) {
          var old = {};
          if (animate) Array.prototype.forEach.call(board.children, function (el) { old[el.dataset.idx] = el.getBoundingClientRect(); });
          board.replaceChildren.apply(board, order.map(function (t, pos) {
            return h('div', {
              class: 'tile' + (isLocked(pos) ? ' locked' : '') + (pos === selected ? ' selected' : ''),
              role: 'button', tabindex: isLocked(pos) ? '-1' : '0', dataset: { pos: pos, idx: t.idx },
              'aria-label': 'Tile ' + (pos + 1) + (isLocked(pos) ? ' (locked)' : ''), style: { '--c': t.hex }
            });
          }));
          if (animate) Array.prototype.forEach.call(board.children, function (el) {
            var o = old[el.dataset.idx]; if (!o) return;
            var nw = el.getBoundingClientRect(), dx = o.left - nw.left, dy = o.top - nw.top;
            if (!dx && !dy) return;
            el.style.transition = 'none'; el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
            el.getBoundingClientRect();
            el.style.transition = 'transform .32s cubic-bezier(.22,.8,.24,1), scale .2s, box-shadow .25s';
            el.style.transform = '';
          });
          if (focusPos != null && board.children[focusPos]) board.children[focusPos].focus();
        }
        function swap(a, b) { var t = order[a]; order[a] = order[b]; order[b] = t; }
        function tap(pos) {
          if (selected === -1) selected = pos;
          else if (selected === pos) selected = -1;
          else { swap(selected, pos); selected = -1; }
        }
        function clearGhost() {
          if (drag && drag.ghost) drag.ghost.remove();
          board.querySelectorAll('.over,.dragging').forEach(function (e) { e.classList.remove('over', 'dragging'); });
        }
        board.addEventListener('pointerdown', function (e) {
          if (submitted) return;
          var el = e.target.closest('.tile');
          if (!el || el.classList.contains('locked')) return;
          drag = { pos: +el.dataset.pos, el: el, sx: e.clientX, sy: e.clientY, moved: false, ghost: null, pid: e.pointerId };
          try { el.setPointerCapture(e.pointerId); } catch (err) {}
        });
        board.addEventListener('pointermove', function (e) {
          if (!drag || e.pointerId !== drag.pid) return;
          if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) {
            drag.moved = true;
            var r = drag.el.getBoundingClientRect();
            var g = h('div', { class: 'tile ghost', style: { '--c': order[drag.pos].hex } });
            g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
            document.body.appendChild(g);
            drag.ghost = g; drag.el.classList.add('dragging');
          }
          if (drag.moved) {
            var gw = drag.ghost.offsetWidth;
            drag.ghost.style.left = (e.clientX - gw / 2) + 'px';
            drag.ghost.style.top = (e.clientY - gw / 2) + 'px';
            board.querySelectorAll('.over').forEach(function (x) { x.classList.remove('over'); });
            var under = document.elementFromPoint(e.clientX, e.clientY);
            var t = under && under.closest ? under.closest('.tile') : null;
            if (t && board.contains(t) && !t.classList.contains('locked') && t !== drag.el) t.classList.add('over');
          }
        });
        function endDrag(e, cancelled) {
          if (!drag || e.pointerId !== drag.pid) return;
          var d = drag, did = false;
          if (!cancelled) {
            if (d.moved) {
              var under = document.elementFromPoint(e.clientX, e.clientY);
              var t = under && under.closest ? under.closest('.tile') : null;
              if (t && board.contains(t) && !t.classList.contains('locked') && +t.dataset.pos !== d.pos) { swap(d.pos, +t.dataset.pos); did = true; }
              selected = -1;
            } else { tap(d.pos); did = true; }
          }
          clearGhost(); drag = null; render(null, did);
        }
        board.addEventListener('pointerup', function (e) { endDrag(e, false); });
        board.addEventListener('pointercancel', function (e) { endDrag(e, true); });
        board.addEventListener('keydown', function (e) {
          if (submitted || (e.key !== 'Enter' && e.key !== ' ')) return;
          var el = e.target.closest('.tile');
          if (!el || el.classList.contains('locked')) return;
          e.preventDefault();
          var pos = +el.dataset.pos;
          tap(pos); render(pos, true);
        });

        render();
        var submit = V.ui.button('Submit', 'primary');
        ctx.stage.replaceChildren(h('p', { class: 'hint', text: 'Make the colors flow smoothly' }), board, submit);
        await ctx.waitClick(submit);
        if (ctx.dead) return;
        submitted = true;

        var tol = Math.max(2, 0.2 * N);
        function credit(t, pos) { return Math.max(0, 1 - Math.abs(pos - t.idx) / tol); }
        var sum = 0, exact = 0;
        order.forEach(function (t, pos) { sum += credit(t, pos); if (t.idx === pos) exact++; });
        var score = Math.round((sum / N) * 10 * 100) / 100;
        total = Math.round((total + score) * 100) / 100;
        perLevel.push(score);
        ctx.setScore(total);
        var next = V.ui.button(li === ARR_LEVELS.length - 1 ? 'Finish' : 'Next level', 'primary');
        ctx.stage.replaceChildren(
          h('div', { class: 'big-points', text: fmt(score) + ' / 10' }),
          h('p', { class: 'hint', text: exact + ' of ' + N + ' tiles exactly right' }),
          h('div', { class: 'result-pair' },
            h('div', null, h('h4', { text: 'Yours' }), staticGrid(order, cols, credit)),
            h('div', null, h('h4', { text: 'Correct' }), staticGrid(tiles, cols, null))),
          h('div', { class: 'legend' }, h('span', { class: 'l-ok', text: 'Exact' }), h('span', { class: 'l-near', text: 'Close' }), h('span', { class: 'l-far', text: 'Far' })),
          next);
        await ctx.waitClick(next);
        if (ctx.dead) return;
      }
      var details = h('div', { class: 'details table-wrap' }, h('table', null,
        h('thead', null, h('tr', null, ['Level', 'Tiles', 'Score'].map(function (t) { return h('th', { text: t }); }))),
        h('tbody', null, perLevel.map(function (s, i) {
          return h('tr', null, h('td', { text: String(i + 1) }), h('td', { text: String(ARR_LEVELS[i].rows * ARR_LEVELS[i].cols) }), h('td', { text: fmt(s) + ' / 10' }));
        }))));
      ctx.finish({ score: total, accuracy: total / 30, completed: ARR_LEVELS.length, total: ARR_LEVELS.length, unit: 'Levels', details: details });
    })(); }
  };

  /* ===================== GAME 5: Number Order Guesser ===================== */
  var numberGame = {
    id: 'number', name: 'Number Order Guesser',
    short: 'Memorize digits for 5 seconds, then type them in order.',
    meta: ['10 levels', '1 to 10 digits'], max: 10,
    intro: {
      objective: 'Memorize the digits, then type them in order.',
      rules: [
        'Single digits 0-9. The same digit never appears twice in a row.',
        'Level 1 has 1 digit, level 10 has 10 digits.',
        '5 seconds to memorize, every level.'
      ],
      scoring: ['Partial credit per level (share of correct positions). Max 10.']
    },
    run: function (ctx) { return (async function () {
      var LEVELS = 10, SECS = CONFIG.numberMemorizeSeconds, total = 0, perfect = 0, hitsAll = 0, posAll = 0;
      for (var lv = 1; lv <= LEVELS; lv++) {
        ctx.setLevel('Level ' + lv + ' / ' + LEVELS, lv - 1, LEVELS);
        ctx.setScore(total);
        var seq = [];
        for (var i = 0; i < lv; i++) { var dg; do { dg = rand(0, 9); } while (i > 0 && dg === seq[i - 1]); seq.push(dg); }
        ctx.stage.replaceChildren(
          h('p', { class: 'hint', text: 'Memorize' }),
          h('div', { class: 'digits' }, seq.map(function (d) { return h('div', { class: 'digit', text: String(d) }); })));
        await ctx.countdown(SECS, function (left, frac) { ctx.setTimer(left, frac); });
        if (ctx.dead) return;
        ctx.hideTimer();

        var ans = [];
        var slots = seq.map(function () { return h('div', { class: 'digit empty', text: '·' }); });
        var submit = V.ui.button('Submit', 'primary');
        submit.disabled = true;
        function renderSlots(popIdx) {
          slots.forEach(function (el, idx) {
            if (ans[idx] != null) { el.className = 'digit' + (idx === popIdx ? ' pop' : ''); el.textContent = String(ans[idx]); }
            else { el.className = 'digit empty'; el.textContent = '·'; }
          });
          submit.disabled = ans.length !== seq.length;
        }
        function add(d) { if (ans.length < seq.length) { ans.push(d); renderSlots(ans.length - 1); } }
        function back() { ans.pop(); renderSlots(); }
        var keys = [];
        for (var d = 0; d <= 9; d++) (function (dd) { keys.push(h('button', { type: 'button', text: String(dd), onclick: function () { add(dd); } })); })(d);
        keys.push(h('button', { type: 'button', class: 'wide', text: 'Delete', onclick: back }));
        ctx.stage.replaceChildren(h('div', { class: 'digits' }, slots), h('div', { class: 'keypad' }, keys), submit);
        var off = ctx.onKey(function (e) {
          if (e.key >= '0' && e.key <= '9') add(+e.key);
          else if (e.key === 'Backspace') { e.preventDefault(); back(); }
          else if (e.key === 'Enter' && !submit.disabled) submit.click();
        });
        await ctx.waitClick(submit);
        off();
        if (ctx.dead) return;

        var hits = 0;
        seq.forEach(function (dd, idx) { if (ans[idx] === dd) hits++; });
        total = Math.round((total + hits / seq.length) * 100) / 100;
        hitsAll += hits; posAll += seq.length; if (hits === seq.length) perfect++;
        ctx.setScore(total);
        var next = V.ui.button(lv === LEVELS ? 'Finish' : 'Next level', 'primary');
        ctx.stage.replaceChildren(
          h('div', { class: 'big-points', text: hits + ' / ' + seq.length }),
          h('div', null, h('p', { class: 'row-label', text: 'Yours' }),
            h('div', { class: 'digits' }, seq.map(function (dd, idx) {
              return h('div', { class: 'digit ' + (ans[idx] === dd ? 'ok' : 'bad'), 'aria-label': (ans[idx] === dd ? 'correct ' : 'wrong ') + ans[idx], text: String(ans[idx]) });
            }))),
          h('div', null, h('p', { class: 'row-label', text: 'Correct' }),
            h('div', { class: 'digits' }, seq.map(function (dd) { return h('div', { class: 'digit', text: String(dd) }); }))),
          next);
        await ctx.waitClick(next);
        if (ctx.dead) return;
      }
      ctx.finish({ score: total, accuracy: hitsAll / posAll, completed: perfect, total: LEVELS, unit: 'Perfect' });
    })(); }
  };

  /* ===================== GAME 6: Reaction Test ===================== */
  function reactLabel(ms) {
    return ms < 200 ? 'Lightning fast' : ms < 250 ? 'Excellent' : ms < 300 ? 'Good' : ms < 400 ? 'Average' : 'Keep practicing';
  }
  var reactGame = {
    id: 'react', name: 'Reaction Test',
    short: 'Click the moment the screen turns green.',
    meta: ['5 rounds', 'Score in ms'], max: 5, lowerIsBetter: true, decimals: 0, suffix: ' ms',
    intro: {
      objective: 'Click as fast as you can when the screen changes color.',
      rules: [
        'The screen starts red. After a random wait it turns green.',
        'Click, tap or press Space the instant it turns green.',
        'Too early? That round does not count and you try it again.',
        '5 rounds.'
      ],
      scoring: ['Score = your average reaction time in milliseconds. Lower is better.']
    },
    run: function (ctx) { return (async function () {
      ctx.stage.classList.add('bleed');
      var ROUNDS = 5, times = [];
      function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
      for (var r = 0; r < ROUNDS; r++) {
        ctx.setLevel('Round ' + (r + 1) + ' / ' + ROUNDS, r, ROUNDS);
        var ms = null;
        while (ms === null) {
          var big = h('div', { class: 'r-big', text: 'Wait…' });
          var sub = h('div', { class: 'r-sub', text: 'Click when the screen turns green' });
          var panel = h('div', { class: 'react wait', role: 'button', tabindex: '0', 'aria-label': 'Wait for green, then click' }, big, sub);
          ctx.stage.replaceChildren(panel);
          var outcome = await new Promise(function (res) {
            var state = 'wait', t0 = 0, off = function () {};
            var timer = setTimeout(function () {
              state = 'go'; panel.className = 'react go';
              big.textContent = 'Click!'; sub.textContent = '';
              t0 = performance.now();
            }, rand(1500, 5000));
            ctx.cleanup(function () { clearTimeout(timer); });
            function hit() {
              if (state === 'done') return;
              var now = performance.now(), was = state;
              state = 'done'; clearTimeout(timer); off();
              panel.removeEventListener('pointerdown', onPtr);
              res(was === 'go' ? { ms: Math.round(now - t0) } : { early: true });
            }
            function onPtr(e) { if (e.button > 0) return; e.preventDefault(); hit(); }
            panel.addEventListener('pointerdown', onPtr);
            off = ctx.onKey(function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hit(); } });
          });
          if (ctx.dead) return;
          if (outcome.early) {
            var again = h('button', { type: 'button', class: 'btn round light', 'aria-label': 'Try again', text: '↻' });
            ctx.stage.replaceChildren(h('div', { class: 'react early' },
              h('div', { class: 'r-big', text: 'Too soon!' }), h('div', { class: 'r-sub', text: 'Wait for green. This round will be repeated.' }), again));
            await ctx.waitClick(again);
            if (ctx.dead) return;
            continue;
          }
          ms = outcome.ms;
        }
        times.push(ms);
        var avg = Math.round(sum(times) / times.length);
        ctx.setScore(avg, avg + ' ms');
        var next = h('button', { type: 'button', class: 'btn round light', 'aria-label': r === ROUNDS - 1 ? 'See final score' : 'Next round', text: '→' });
        ctx.stage.replaceChildren(h('div', { class: 'react done' },
          h('div', { class: 'r-big', text: ms + ' ms' }), h('div', { class: 'r-sub', text: reactLabel(ms) }), next));
        await ctx.waitClick(next);
        if (ctx.dead) return;
      }
      var finalAvg = Math.round(sum(times) / ROUNDS);
      var details = h('div', { class: 'details table-wrap' }, h('table', null,
        h('thead', null, h('tr', null, ['Round', 'Time'].map(function (t) { return h('th', { text: t }); }))),
        h('tbody', null, times.map(function (t, i) { return h('tr', null, h('td', { text: String(i + 1) }), h('td', { text: t + ' ms' })); }))));
      ctx.finish({
        score: finalAvg, accuracy: 1, completed: ROUNDS, total: ROUNDS,
        boxes: [[Math.min.apply(null, times) + ' ms', 'Fastest'], [Math.max.apply(null, times) + ' ms', 'Slowest']],
        message: reactLabel(finalAvg) + '. Lower is better.', details: details
      });
    })(); }
  };

  /* ===================== GAME 7: Grid Memory ===================== */
  function gmConfig(level) {
    var size = Math.min(7, 3 + Math.floor((level - 1) / 3));
    return { size: size, tiles: Math.min(level + 2, Math.floor(size * size * 0.6)) };
  }
  var gmGame = {
    id: 'grid', name: 'Grid Memory',
    short: 'Remember which squares light up. 3 lives.',
    meta: ['3 lives', '20 levels'], max: 20,
    intro: {
      objective: 'Remember which squares light up, then tap them.',
      rules: [
        'Some squares flash, then go dark.',
        'Tap every square that lit up. Order does not matter.',
        'A wrong tap costs one of your 3 lives and you retry the level.',
        'Each level adds a square, and the grid grows.'
      ],
      scoring: ['Score = highest level cleared. Max 20.']
    },
    run: function (ctx) { return (async function () {
      var LEVELS = 20, LIVES = 3, lives = LIVES, level = 1, cleared = 0, attempts = 0;
      ctx.setLives(lives, LIVES);
      while (level <= LEVELS && lives > 0) {
        var cfg = gmConfig(level), n = cfg.size, count = n * n;
        ctx.setLevel('Level ' + level + ' / ' + LEVELS, level - 1, LEVELS);
        ctx.setScore(cleared);
        var all = []; for (var i = 0; i < count; i++) all.push(i);
        var targets = shuffle(all).slice(0, cfg.tiles), isTarget = {};
        targets.forEach(function (t) { isTarget[t] = true; });
        var cells = all.map(function (idx) { return h('button', { type: 'button', class: 'gm-cell', disabled: true, 'aria-label': 'Square ' + (idx + 1) }); });
        var msg = h('p', { class: 'hint', text: 'Watch the squares', 'aria-live': 'polite' });
        ctx.stage.replaceChildren(msg, h('div', { class: 'gm-grid', style: { '--n': n, '--gap': Math.max(4, 12 - n) + 'px' } }, cells));
        await ctx.sleep(700);
        if (ctx.dead) return;
        targets.forEach(function (t) { cells[t].classList.add('lit'); });
        await ctx.sleep(900 + 120 * cfg.tiles);
        if (ctx.dead) return;
        targets.forEach(function (t) { cells[t].classList.remove('lit'); });
        await ctx.sleep(250);
        if (ctx.dead) return;
        msg.textContent = 'Tap the squares you saw';
        attempts++;
        var found = 0, failed = false;
        await new Promise(function (res) {
          cells.forEach(function (c, idx) {
            c.disabled = false;
            c.addEventListener('click', function () {
              c.disabled = true;
              if (isTarget[idx]) { c.classList.add('hit'); found++; if (found === cfg.tiles) res(); }
              else { c.classList.add('miss'); failed = true; res(); }
            });
          });
        });
        if (ctx.dead) return;
        cells.forEach(function (c) { c.disabled = true; });
        if (failed) {
          lives--; ctx.setLives(lives, LIVES);
          targets.forEach(function (t) { if (!cells[t].classList.contains('hit')) cells[t].classList.add('reveal'); });
          msg.textContent = lives > 0 ? 'Wrong square. Life lost, try this level again.' : 'Out of lives.';
          msg.className = 'msg bad';
        } else {
          cleared++; level++;
          msg.textContent = 'Correct'; msg.className = 'msg ok';
        }
        ctx.setScore(cleared);
        await ctx.sleep(failed ? 1900 : 750);
        if (ctx.dead) return;
      }
      ctx.finish({ score: cleared, accuracy: cleared / attempts, completed: cleared, total: LEVELS, unit: 'Cleared' });
    })(); }
  };

  /* ===================== GAME 8: Circle Rush ===================== */
  var RUSH = {
    easy:   { label: 'Easy',   speed: 140, size: 64, note: 'Slow circles' },
    medium: { label: 'Medium', speed: 300, size: 56, note: 'Fast circles' },
    hard:   { label: 'Hard',   speed: 520, size: 48, note: 'Very fast circles' }
  };
  var rushGame = {
    id: 'rush', name: 'Circle Rush',
    short: 'Click moving circles for 30 seconds. Pick your speed.',
    meta: ['30 seconds', '3 speeds'], decimals: 0, suffix: ' circles', variants: ['easy', 'medium', 'hard'],
    intro: {
      objective: 'Click as many moving circles as you can in 30 seconds.',
      rules: [
        'Pick a speed: Easy, Medium or Hard. Only the circle speed changes.',
        'One circle at a time bounces around the play area. Click it and the next one appears.',
        'Every speed lasts exactly 30 seconds.'
      ],
      scoring: ['Score = circles clicked. Each speed keeps its own best score.']
    },
    run: function (ctx) { return (async function () {
      var DURATION = 30;
      var choices = Object.keys(RUSH).map(function (k) {
        return h('button', { type: 'button', class: 'choice-btn', dataset: { k: k } },
          h('b', { text: RUSH[k].label }), h('span', { text: RUSH[k].note }));
      });
      ctx.setLevel('Choose speed', 0, 1);
      ctx.setScore(0);
      ctx.stage.replaceChildren(h('p', { class: 'hint', text: 'Choose a speed' }), h('div', { class: 'choice' }, choices));
      var key = await new Promise(function (res) {
        choices.forEach(function (b) { b.addEventListener('click', function () { res(b.dataset.k); }, { once: true }); });
      });
      if (ctx.dead) return;
      var cfg = RUSH[key];

      var ready = h('div', { class: 'tr-ready', text: '3' });
      var arena = h('div', { class: 'tr-arena', 'aria-label': 'Play area' }, ready);
      ctx.stage.replaceChildren(h('p', { class: 'hint', text: cfg.label + ': click every circle you can' }), arena);
      ctx.setLevel(cfg.label, 0, DURATION);
      for (var c = 3; c > 0; c--) { ready.textContent = String(c); await ctx.sleep(700); if (ctx.dead) return; }
      ready.remove();

      var hits = 0, misses = 0, running = true, raf = 0, last = performance.now();
      var el = null, x = 0, y = 0, vx = 0, vy = 0, lastHit = null;
      function place() { el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; }
      function spawn() {
        var w = arena.clientWidth, hh = arena.clientHeight, s = cfg.size, nx, ny, tries = 0;
        do { nx = Math.random() * (w - s); ny = Math.random() * (hh - s); tries++; }
        while (lastHit && tries < 12 && Math.hypot(nx - lastHit.x, ny - lastHit.y) < 120);
        x = nx; y = ny;
        var a = Math.random() * Math.PI * 2;
        vx = Math.cos(a) * cfg.speed; vy = Math.sin(a) * cfg.speed;
        el = h('div', { class: 'tr-target', style: { width: s + 'px', height: s + 'px' } }, h('div', { class: 'tr-dot' }));
        place();
        el.addEventListener('pointerdown', onHit);
        arena.appendChild(el);
      }
      function onHit(e) {
        if (e.button > 0 || !running) return;
        e.preventDefault(); e.stopPropagation();
        hits++; ctx.setScore(hits);
        lastHit = { x: x, y: y };
        var burst = h('div', { class: 'tr-burst', style: { left: x + 'px', top: y + 'px', width: cfg.size + 'px', height: cfg.size + 'px' } });
        arena.appendChild(burst);
        setTimeout(function () { burst.remove(); }, 380);
        el.remove(); spawn();
      }
      arena.addEventListener('pointerdown', function (e) {
        if (!running || e.button > 0) return;
        misses++; arena.classList.add('miss');
        setTimeout(function () { arena.classList.remove('miss'); }, 140);
      });
      function frame(now) {
        if (!running) return;
        var dt = Math.min(0.05, (now - last) / 1000); last = now;
        var w = arena.clientWidth, hh = arena.clientHeight, s = cfg.size;
        x += vx * dt; y += vy * dt;
        if (x < 0) { x = 0; vx = Math.abs(vx); } else if (x > w - s) { x = w - s; vx = -Math.abs(vx); }
        if (y < 0) { y = 0; vy = Math.abs(vy); } else if (y > hh - s) { y = hh - s; vy = -Math.abs(vy); }
        place();
        raf = requestAnimationFrame(frame);
      }
      ctx.cleanup(function () { running = false; cancelAnimationFrame(raf); });
      spawn();
      last = performance.now();
      raf = requestAnimationFrame(frame);
      await ctx.countdown(DURATION, function (left) {
        ctx.setTimer(left, left / DURATION);
        ctx.setLevel(cfg.label, DURATION - left, DURATION);
      });
      running = false; cancelAnimationFrame(raf);
      if (ctx.dead) return;
      ctx.hideTimer();

      var total = hits + misses;
      ctx.finish({
        score: hits, accuracy: total ? hits / total : 0, completed: hits, total: hits, variant: key,
        title: 'Circle Rush · ' + cfg.label,
        boxes: [[(total ? Math.round(hits / total * 100) : 0) + '%', 'Accuracy'], [(hits / DURATION).toFixed(2) + '/s', 'Speed']],
        message: hits === 0 ? 'No circles this time. Try again.' : hits + ' circles on ' + cfg.label + '. Beat it.'
      });
    })(); }
  };

  V.games = [hexGame, diffGame, orderGame, arrangeGame, numberGame, reactGame, gmGame, rushGame];
  V.gameById = function (id) { return V.games.filter(function (g) { return g.id === id; })[0] || null; };
})();
