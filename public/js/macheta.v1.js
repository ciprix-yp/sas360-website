/* Poarta scenei Macheta (docs/design/implementare-B.md 4.2-4.3). Sincron, in <head>; la o schimbare incompatibila cu HTML-ul/CSS-ul publicat se schimba numele. */
(function (w, d) {
  var root = d.documentElement;
  // Prototip ADR-0021: asezarea hero-ului pe mobil, comutabila din URL (?asezare=a sau ?asezare=b; orice alta valoare: b).
  // Lista alba: doar literele a / b ajung in atribut. Inainte de prima desenare, deci fara salt de aspect.
  var as = w.URLSearchParams ? new w.URLSearchParams(w.location.search).get('asezare') : null;
  root.setAttribute('data-asezare', as === 'a' ? 'a' : 'b');
  if (w.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('motion-ok');
  // la DOM parsat (DOMContentLoaded asteapta modulele)
  var start = function () {
    if (d.readyState === 'loading') return;
    d.removeEventListener('readystatechange', start);
    var scene = d.querySelector('[data-scene="macheta"]');
    var building = scene && scene.querySelector('[data-el="building"]');
    var model = scene && scene.querySelector('[data-model]');
    if (!building || !model) return;
    var run = 0;
    var done = function () {
      run++;
      scene.classList.remove('is-playing');
      scene.classList.add('is-done');
    };
    var play = function () {
      var id = ++run;
      scene.classList.remove('is-done', 'is-playing');
      w.requestAnimationFrame(function () {
        w.requestAnimationFrame(function () {
          if (id === run) scene.classList.add('is-playing');
        });
      });
    };
    // fetele au si ele animationend: doar planul cladirii incheie demonstratia
    scene.addEventListener('animationend', function (e) { if (e.target === building) done(); });
    var replay = scene.querySelector('[data-replay]');
    if (replay) replay.addEventListener('click', play);
    var io;
    w.addEventListener('pageshow', function (e) { if (e.persisted) { if (io) io.disconnect(); done(); } });
    if (!w.IntersectionObserver) return play();
    io = new w.IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect();
        play();
      }
    }, { threshold: 0.4 });
    io.observe(model);
  };
  if (d.readyState === 'loading') d.addEventListener('readystatechange', start);
  else start();
})(window, document);
