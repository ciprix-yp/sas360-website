/* Poarta scenei Macheta (docs/design/implementare-B.md 4.2-4.3). Sincron, in <head>; la schimbare se schimba numele. */
(function (w, d) {
  var root = d.documentElement;
  if (w.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('motion-ok');
  d.addEventListener('DOMContentLoaded', function () {
    var scene = d.querySelector('[data-scene="macheta"]');
    var building = scene && scene.querySelector('[data-el="building"]');
    var model = scene && scene.querySelector('[data-model]');
    if (!building || !model) return;
    var run = 0;
    var paused = function () { return root.classList.contains('motion-paused'); };
    var done = function () {
      run++;
      scene.classList.remove('is-playing');
      scene.classList.add('is-done');
    };
    var play = function () {
      if (paused()) return done();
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
    d.addEventListener('sas360:motion-pause', function () { if (paused()) done(); });
    var io;
    w.addEventListener('pageshow', function (e) { if (e.persisted) { if (io) io.disconnect(); done(); } });
    if (paused()) return done();
    if (!w.IntersectionObserver) return play();
    io = new w.IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect();
        play();
      }
    }, { threshold: 0.4 });
    io.observe(model);
  });
})(window, document);
