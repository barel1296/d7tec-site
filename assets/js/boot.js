/* D7Tec · boot (tiny, loaded synchronously in <head>)
   Marks the document as script-enabled, re-applies saved accessibility preferences before first
   paint so nothing flashes, fetches the web font early where it is needed, and holds the hero
   copy back on PPC landing URLs until the matching headline is in. No tracking happens here. */
(function () {
  var d = document.documentElement;
  d.classList.add('js');
  try {
    var a = JSON.parse(localStorage.getItem('d7_a11y') || '{}');
    ['contrast', 'readable', 'cb', 'mono', 'still', 'links'].forEach(function (k) { if (a[k]) d.classList.add('a11y-' + k); });
    if (a.text === 1 || a.text === 2) d.classList.add('a11y-text-' + a.text);
  } catch (e) { /* storage blocked: defaults apply */ }

  /* Apple devices use their system face. Everywhere else the self-hosted Manrope carries the page,
     so it is requested before the stylesheet asks for it. */
  if (!/Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '')) {
    var files = ['latin'];
    if ((d.lang || '').slice(0, 2) === 'ru') files.push('cyrillic');
    files.forEach(function (f) {
      var l = document.createElement('link');
      l.rel = 'preload'; l.as = 'font'; l.type = 'font/woff2'; l.crossOrigin = 'anonymous';
      l.href = '/assets/fonts/manrope-' + f + '.woff2';
      document.head.appendChild(l);
    });
  }

  /* ?focus=<key>: main.js swaps the hero copy and removes this class; the timer is the failsafe */
  if (/[?&]focus=/.test(location.search)) {
    d.classList.add('pv');
    setTimeout(function () { d.classList.remove('pv'); }, 2500);
  }
})();
