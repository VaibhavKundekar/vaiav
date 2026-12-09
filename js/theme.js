(function () {
  var t = null;
  try { t = localStorage.getItem('vaiav.theme'); } catch (e) {}
  // Light is the default on first load; the player can switch and it is remembered.
  if (t !== 'light' && t !== 'dark') t = 'light';
  document.documentElement.setAttribute('data-theme', t);
})();
