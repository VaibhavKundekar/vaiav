/* VAIAV app: routing, home page, stats page, theme toggle */
(function () {
  'use strict';
  var V = window.VAIAV, h = V.util.h, fmt = V.util.fmt;
  var main = document.getElementById('main');
  var teardown = null;

  /* ----- Theme ----- */
  var toggle = document.getElementById('theme-toggle');
  function paintToggle() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    toggle.textContent = dark ? '☀' : '☾';
    toggle.setAttribute('title', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }
  toggle.addEventListener('click', function () {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('vaiav.theme', next); } catch (e) {}
    paintToggle();
  });
  paintToggle();

  /* ----- Pages ----- */
  function homePage() {
    main.replaceChildren(h('div', { class: 'fade-in' },
      h('section', { class: 'hero' },
        h('h1', { class: 'brand', text: 'VAIAV' }),
        h('p', { class: 'tagline', text: 'think | play | repeat' }),
        h('p', { class: 'pillars', text: 'COLOR • MEMORY • LOGIC • CHALLENGE' }),
        h('p', { class: 'intro', text: 'Eight quick games for your eyes, memory and reflexes. No sign-up. Beat your best.' })),
      h('section', { class: 'cards', 'aria-label': 'Games' }, V.games.map(V.ui.gameCard))));
    document.title = 'VAIAV · think | play | repeat';
  }

  function statsPage() {
    var s = V.stats.read();
    var played = 0, points = 0, tried = 0, byKey = {}, entries = [];
    V.games.forEach(function (g) {
      var keys = g.variants
        ? g.variants.map(function (v) { return { key: g.id + ':' + v, label: g.name + ' \u00B7 ' + v.charAt(0).toUpperCase() + v.slice(1) }; })
        : [{ key: g.id, label: g.name }];
      var any = false;
      keys.forEach(function (k) {
        k.game = g; byKey[k.key] = k; entries.push(k);
        var x = s.games[k.key]; if (x) { played += x.played; points += x.total; any = true; }
      });
      if (any) tried++;
    });
    function head(cols) { return h('thead', null, h('tr', null, cols.map(function (t) { return h('th', { text: t }); }))); }

    var best = h('div', { class: 'table-wrap' }, h('table', null, head(['Game', 'Best', 'Played', 'Points']),
      h('tbody', null, entries.map(function (k) {
        var x = s.games[k.key], g = k.game;
        return h('tr', null, h('td', { text: k.label }), h('td', { text: x ? V.ui.fmtScore(g, x.best) : '\u2013' }),
          h('td', { text: x ? String(x.played) : '0' }), h('td', { text: x && !g.lowerIsBetter ? fmt(x.total) : (x ? '\u2013' : '0') }));
      }))));

    var recent = s.recent.length
      ? h('div', { class: 'table-wrap' }, h('table', null, head(['Game', 'Score', 'When']),
          h('tbody', null, s.recent.filter(function (r) { return byKey[r.game]; }).map(function (r) {
            var k = byKey[r.game];
            return h('tr', null, h('td', { text: k.label }), h('td', { text: V.ui.fmtScore(k.game, r.score) }),
              h('td', { text: new Date(r.date).toLocaleDateString() + ' ' + new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }));
          }))))
      : h('p', { class: 'muted', text: 'No games yet.' });

    main.replaceChildren(h('div', { class: 'stats-wrap fade-in' },
      h('h2', { text: 'My Stats' }),
      h('div', { class: 'stat-grid' },
        V.ui.statBox(String(played), 'Played'), V.ui.statBox(fmt(points), 'Points'), V.ui.statBox(tried + '/' + V.games.length, 'Tried')),
      h('div', { class: 'card' }, h('h3', { text: 'Best scores' }), best),
      h('div', { class: 'card' }, h('h3', { text: 'Recent' }), recent),
      h('div', { class: 'actions' },
        V.ui.button('Back to Games', 'primary', function () { location.hash = '#/'; }),
        V.ui.button('Reset stats', '', function () {
          if (window.confirm('Delete all saved scores on this device?')) { V.stats.reset(); statsPage(); }
        }))));
    document.title = 'My Stats · VAIAV';
  }

  function notFound() {
    main.replaceChildren(h('div', { class: 'game-wrap' }, h('div', { class: 'card intro' }, h('h2', { text: 'Page not found' }),
      h('div', { class: 'actions' }, V.ui.button('Back to Games', 'primary', function () { location.hash = '#/'; })))));
  }

  /* ----- Router ----- */
  function setActive(name) {
    document.querySelectorAll('[data-nav]').forEach(function (a) { a.classList.toggle('active', a.dataset.nav === name); });
  }
  function route() {
    if (teardown) { teardown(); teardown = null; }
    var hash = location.hash || '#/';
    var m = /^#\/play\/([a-z]+)$/.exec(hash);
    if (hash === '#/' || hash === '#' || hash === '') { setActive('home'); homePage(); }
    else if (hash === '#/stats') { setActive('stats'); statsPage(); }
    else if (m && V.gameById(m[1])) {
      var g = V.gameById(m[1]);
      setActive('home');
      document.title = g.name + ' · VAIAV';
      teardown = V.mountGame(g, main, function () { location.hash = '#/'; });
    } else { setActive(''); notFound(); }
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', route);
  route();
})();
