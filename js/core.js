/* VAIAV core: helpers, color math, storage, reusable UI components, game shell */
(function () {
  'use strict';
  var V = (window.VAIAV = window.VAIAV || {});

  /* ---------- Small helpers ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'style') Object.keys(v).forEach(function (p) { el.style.setProperty(p, v[p]); });
        else if (k === 'dataset') Object.keys(v).forEach(function (d) { el.dataset[d] = v[d]; });
        else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(c && c.nodeType ? c : document.createTextNode(String(c)));
  }
  function rand(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function fmt(n) { return String(+Number(n).toFixed(2)); }

  /* ---------- Color math ---------- */
  function hslToRgb(hh, s, l) {
    s /= 100; l /= 100;
    var a = s * Math.min(l, 1 - l);
    function f(n) {
      var k = (n + hh / 30) % 12;
      return l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    }
    return [f(0), f(8), f(4)].map(function (v) { return Math.round(v * 255); });
  }
  function rgbToHex(rgb) {
    return '#' + rgb.map(function (v) {
      return clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    }).join('').toUpperCase();
  }
  function rgbToLab(rgb) {
    function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    var R = lin(rgb[0]), G = lin(rgb[1]), B = lin(rgb[2]);
    var X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047;
    var Y = 0.2126729 * R + 0.7151522 * G + 0.0721750 * B;
    var Z = (0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / 1.08883;
    function f(t) { return t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116; }
    var fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  function labToRgb(lab) {
    var fy = (lab[0] + 16) / 116, fx = fy + lab[1] / 500, fz = fy - lab[2] / 200;
    function finv(t) { var t3 = t * t * t; return t3 > 216 / 24389 ? t3 : (116 * t - 16) / (24389 / 27); }
    var X = finv(fx) * 0.95047, Y = finv(fy), Z = finv(fz) * 1.08883;
    var R = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z;
    var G = -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z;
    var B = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;
    function gam(v) {
      v = clamp(v, 0, 1);
      return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255);
    }
    return [gam(R), gam(G), gam(B)];
  }
  /* CIEDE2000 colour difference (Sharma, Wu & Dalal reference implementation) */
  function deltaE2000(c1, c2) {
    var rad = Math.PI / 180, deg = 180 / Math.PI;
    var L1 = c1[0], a1 = c1[1], b1 = c1[2], L2 = c2[0], a2 = c2[1], b2 = c2[2];
    var C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
    var G = 0.5 * (1 - Math.sqrt(Math.pow(Cb, 7) / (Math.pow(Cb, 7) + Math.pow(25, 7))));
    var a1p = (1 + G) * a1, a2p = (1 + G) * a2;
    var C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
    var h1p = (Math.atan2(b1, a1p) * deg + 360) % 360;
    var h2p = (Math.atan2(b2, a2p) * deg + 360) % 360;
    var dLp = L2 - L1, dCp = C2p - C1p, dhp = 0;
    if (C1p * C2p !== 0) {
      dhp = h2p - h1p;
      if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360;
    }
    var dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * rad / 2);
    var Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2, hbp;
    if (C1p * C2p === 0) hbp = h1p + h2p;
    else if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
    else hbp = (h1p + h2p + (h1p + h2p < 360 ? 360 : -360)) / 2;
    var T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad) +
      0.32 * Math.cos((3 * hbp + 6) * rad) - 0.20 * Math.cos((4 * hbp - 63) * rad);
    var dTheta = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
    var Rc = 2 * Math.sqrt(Math.pow(Cbp, 7) / (Math.pow(Cbp, 7) + Math.pow(25, 7)));
    var Sl = 1 + 0.015 * Math.pow(Lbp - 50, 2) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
    var Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T;
    var Rt = -Math.sin(2 * dTheta * rad) * Rc;
    var x = dLp / Sl, y = dCp / Sc, z = dHp / Sh;
    return Math.sqrt(x * x + y * y + z * z + Rt * y * z);
  }

  /* Score for Hexcode Guesser: piecewise-linear map from Delta E 2000 to 0-10 points.
     dE <= 2 -> 10 (not noticeable) | 5 -> 8 | 10 -> 6 | 20 -> 3 | >= 40 -> 0 */
  var KNOTS = [[0, 10], [2, 10], [5, 8], [10, 6], [20, 3], [40, 0]];
  function pointsFromDeltaE(dE) {
    if (dE >= 40) return 0;
    for (var i = 1; i < KNOTS.length; i++) {
      if (dE <= KNOTS[i][0]) {
        var a = KNOTS[i - 1], b = KNOTS[i];
        var t = (dE - a[0]) / (b[0] - a[0]);
        return Math.round((a[1] + (b[1] - a[1]) * t) * 10000) / 10000;
      }
    }
    return 0;
  }
  function ratingFor(points) {
    if (points >= 10) return 'Excellent match';
    if (points >= 8) return 'Very close';
    if (points >= 6) return 'Good match';
    if (points >= 3) return 'Moderate match';
    return 'Poor match';
  }

  V.util = { h: h, rand: rand, shuffle: shuffle, clamp: clamp, fmt: fmt };
  V.color = {
    hslToRgb: hslToRgb, rgbToHex: rgbToHex, rgbToLab: rgbToLab, labToRgb: labToRgb,
    deltaE2000: deltaE2000, pointsFromDeltaE: pointsFromDeltaE, ratingFor: ratingFor
  };

  /* ---------- Local statistics (browser only) ---------- */
  var KEY = 'vaiav.stats.v1';
  function readStats() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (d && typeof d === 'object') {
        return { games: d.games && typeof d.games === 'object' ? d.games : {}, recent: Array.isArray(d.recent) ? d.recent : [] };
      }
    } catch (e) {}
    return { games: {}, recent: [] };
  }
  function writeStats(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  V.stats = {
    read: readStats,
    record: function (id, score, max, lowerBetter) {
      var s = readStats();
      var g = s.games[id] || { played: 0, best: 0, total: 0 };
      var prev = g.played ? g.best : null;
      g.played += 1;
      if (!lowerBetter) g.total = +(g.total + score).toFixed(4);
      var isNew = prev === null || (lowerBetter ? score < prev : score > prev);
      if (isNew) g.best = score;
      s.games[id] = g;
      s.recent.unshift({ game: id, score: score, max: max, date: Date.now() });
      s.recent = s.recent.slice(0, 15);
      writeStats(s);
      return { isNew: isNew, prev: prev, best: g.best };
    },
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} }
  };
})();
