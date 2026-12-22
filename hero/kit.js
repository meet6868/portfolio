/* Shared helpers for the hero deck. Each hero/<scene>.js pushes a scene into HeroScenes;
   hero/deck.js (loaded last) builds the card deck from them.

   Scene shape:
   { id, tab, title, hint, project, name, metric, duration,
     create(stageEl, api) -> { start(), stop(), theme() } }
   api: { reduce, colors(), hold() }   hold() pauses autoplay for a while after the visitor interacts. */
window.HeroScenes = [];
window.HeroKit = {
  timers: function () {
    var ids = [];
    return {
      after: function (ms, fn) { ids.push(setTimeout(fn, ms)); },
      clear: function () { ids.forEach(clearTimeout); ids = []; }
    };
  },
  // types text into el at `cps` characters per second, then calls done
  type: function (el, text, cps, timers, done) {
    var i = 0;
    el.textContent = "";
    (function step() {
      i++;
      el.textContent = text.slice(0, i);
      if (i < text.length) timers.after(1000 / cps, step);
      else if (done) done();
    })();
  },
  esc: function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  },
  // canvas helper: keeps a canvas sized to its box at device pixel ratio
  fitCanvas: function (canvas, onSize) {
    var ctx = canvas.getContext("2d");
    function fit() {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      onSize(r.width, r.height);
    }
    // first fit happens after we return, so callers have ctx before onSize runs
    if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas);
    else { window.addEventListener("resize", fit); setTimeout(fit, 0); }
    return ctx;
  },
  logger: function (el, max) {
    return function (html) {
      var line = document.createElement("div");
      line.innerHTML = html;
      el.appendChild(line);
      while (el.children.length > (max || 3)) el.removeChild(el.firstChild);
    };
  }
};
