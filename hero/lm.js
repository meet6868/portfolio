/* Scene: Hindi vs Nepali language models built from scratch.
   A causal attention map fills in token by token. Toggle pretrained vs reasoning-finetuned to see
   the attention sink on the first token shrink. Weights are an illustrative pattern; the sink
   shares (37.6% -> 12.6%, Hindi model, last layer) and the perplexity / bits-per-byte numbers are measured. */
(function () {
  "use strict";
  var K = window.HeroKit;

  var LANGS = {
    hi: { label: "हिन्दी", tokens: ["▁भारत", "▁की", "▁राज", "धानी", "▁नई", "▁दिल्ली", "▁है"], focus: [0, 2, 3, 5] },
    ne: { label: "नेपाली", tokens: ["▁नेपाल", "को", "▁राज", "धानी", "▁काठमाडौं", "▁हो", "।"], focus: [0, 2, 3, 4] }
  };
  var SINK = { pre: 0.376, ft: 0.126 };

  function rnd(i, j) { var x = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return x - Math.floor(x); }

  function weights(lang, model) {
    var n = lang.tokens.length, rows = [];
    for (var i = 0; i < n; i++) {
      var row = [];
      if (i === 0) { rows.push([1]); continue; }
      var sink = Math.min(0.85, SINK[model] * (0.75 + rnd(i, 1) * 0.5) * (i === 1 ? 1.4 : 1));
      var raw = [], sum = 0;
      for (var j = 1; j <= i; j++) {
        var w = 0.35 + rnd(i, j) * 0.3;
        if (j === i) w += model === "pre" ? 0.9 : 0.5;
        if (j === i - 1) w += 0.4;
        if (model === "ft" && lang.focus.indexOf(j) !== -1) w += 1.1;
        raw.push(w); sum += w;
      }
      row.push(sink);
      raw.forEach(function (w) { row.push((w / sum) * (1 - sink)); });
      rows.push(row);
    }
    return rows;
  }

  window.HeroScenes.push({
    id: "lm",
    tab: "Hindi · Nepali LM",
    title: "slm-from-scratch · 26.4M params · last-layer attention",
    hint: "toggle language & model",
    project: "slm",
    name: "Language models from scratch",
    metric: "655M / 559M tokens · open-sourced on Hugging Face",
    duration: 13000,
    create: function (stage, api) {
      stage.innerHTML =
        '<div class="lm">' +
          '<div class="lm__top">' +
            '<div class="seg" role="group" aria-label="Language">' +
              '<button type="button" data-lang="hi" aria-pressed="true">Hindi</button>' +
              '<button type="button" data-lang="ne" aria-pressed="false">Nepali</button>' +
            "</div>" +
            '<div class="seg" role="group" aria-label="Model">' +
              '<button type="button" data-model="pre" aria-pressed="true">Pretrained</button>' +
              '<button type="button" data-model="ft" aria-pressed="false">Finetuned</button>' +
            "</div>" +
          "</div>" +
          '<div class="lm__main">' +
            '<div class="lm__grid" aria-label="Causal attention map"></div>' +
            '<div class="lm__side">' +
              '<div class="lm__big"><b class="lm__sink">37.6%</b><span>of last-layer attention lands on the first token (the “sink”)</span></div>' +
              '<div class="lm__bars">' +
                '<p>perplexity <em>per token · misleading</em></p>' +
                bar("Hindi", 25.7, 40, "25.7", true) + bar("Nepali", 37.4, 40, "37.4", false) +
                '<p>bits per byte <em>fair across tokenizers</em></p>' +
                bar("Hindi", 0.464, 0.5, "0.464", false) + bar("Nepali", 0.437, 0.5, "0.437", true) +
              "</div>" +
            "</div>" +
          "</div>" +
          '<p class="lm__cap mono">4 layers · d 640 · 8 heads · no built-in Transformer modules · illustrative weights</p>' +
        "</div>";

      function bar(name, v, max, label, win) {
        return '<div class="lm__bar' + (win ? " is-win" : "") + '"><span>' + name + '</span><i style="width:' + (v / max) * 100 + '%"></i><b>' + label + (win ? " ✓" : "") + "</b></div>";
      }

      var grid = stage.querySelector(".lm__grid"), sinkEl = stage.querySelector(".lm__sink");
      var t = K.timers(), lang = "hi", model = "pre", cells = [], auto = true;

      function build() {
        var L = LANGS[lang], n = L.tokens.length;
        grid.style.setProperty("--n", n);
        var html = '<span class="lm__corner mono">q \\ k</span>';
        for (var j = 0; j < n; j++) html += '<span class="lm__col mono' + (j === 0 ? " is-sink" : "") + '">' + (j === 0 ? "sink" : j + 1) + "</span>";
        for (var i = 0; i < n; i++) {
          html += '<span class="lm__tok">' + L.tokens[i] + "</span>";
          for (var k = 0; k < n; k++) html += '<span class="lm__cell' + (k > i ? " is-masked" : "") + '" data-i="' + i + '" data-k="' + k + '"></span>';
        }
        grid.innerHTML = html;
        cells = grid.querySelectorAll(".lm__cell");
      }

      function paint(rowsShown) {
        var w = weights(LANGS[lang], model);
        cells.forEach(function (c) {
          var i = +c.getAttribute("data-i"), k = +c.getAttribute("data-k");
          if (k > i) return;
          if (i >= rowsShown) { c.style.background = ""; c.removeAttribute("title"); return; }
          var v = w[i][k], pct = Math.round(Math.pow(v, 0.65) * 100);
          c.style.background = "color-mix(in srgb, var(--accent) " + pct + "%, var(--surface-2))";
          c.title = LANGS[lang].tokens[i] + " → " + LANGS[lang].tokens[k] + ": " + (v * 100).toFixed(1) + "%";
        });
        sinkEl.textContent = (SINK[model] * 100).toFixed(1) + "%";
        sinkEl.classList.toggle("is-low", model === "ft");
      }

      function setPressed(attr, val) {
        stage.querySelectorAll("[" + attr + "]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute(attr) === val)); });
      }

      function generate(then) {
        build();
        var n = LANGS[lang].tokens.length;
        for (var r = 0; r <= n; r++) (function (r) { t.after(r * 260, function () { paint(r); if (r === n && then) then(); }); })(r);
      }

      function loop() {
        t.clear();
        setPressed("data-lang", lang); setPressed("data-model", model);
        generate(function () {
          if (!auto) return;
          t.after(2600, function () { model = "ft"; setPressed("data-model", model); paint(99); });
          t.after(6000, function () { lang = lang === "hi" ? "ne" : "hi"; model = "pre"; loop(); });
        });
      }

      stage.querySelectorAll("[data-lang]").forEach(function (b) {
        b.addEventListener("click", function () { api.hold(); auto = false; lang = b.getAttribute("data-lang"); loop(); });
      });
      stage.querySelectorAll("[data-model]").forEach(function (b) {
        b.addEventListener("click", function () {
          api.hold(); auto = false; t.clear(); model = b.getAttribute("data-model");
          setPressed("data-model", model); paint(99);
        });
      });

      build();
      return {
        start: function () { auto = true; loop(); },
        stop: function () { t.clear(); }
      };
    }
  });
})();
