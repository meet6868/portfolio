/* Scene: Legal RAG over the EU GDPR.
   Shows dense retrieval ranking, then the cross-encoder re-rank moving the right clause to the top,
   then a grounded answer with a citation. Queries and scores are illustrative; article titles are real. */
(function () {
  "use strict";
  var K = window.HeroKit;

  var QUERIES = [
    {
      chip: "fix my data",
      q: "Can I make a company fix wrong data about me?",
      hit: "16",
      dense: [["17", "Right to erasure", 0.58], ["5", "Principles relating to processing", 0.55], ["15", "Right of access", 0.53],
              ["19", "Notification of rectification or erasure", 0.51], ["16", "Right to rectification", 0.49], ["18", "Right to restriction of processing", 0.47]],
      rerank: { "16": 9.1, "19": 6.4, "17": 3.2, "18": 1.9, "15": 0.7, "5": -1.3 },
      answer: "Yes. You can ask the controller to correct inaccurate personal data without undue delay, and to complete incomplete data [Art. 16]."
    },
    {
      chip: "penalties",
      q: "What's the penalty for a company that breaks GDPR?",
      hit: "83",
      dense: [["84", "Penalties", 0.62], ["82", "Right to compensation and liability", 0.57], ["58", "Powers", 0.54],
              ["77", "Right to lodge a complaint", 0.52], ["83", "General conditions for imposing administrative fines", 0.5], ["5", "Principles relating to processing", 0.44]],
      rerank: { "83": 8.7, "84": 5.9, "58": 2.2, "82": 1.4, "77": -0.6, "5": -2.1 },
      answer: "Authorities can impose fines of up to €20 million or 4% of worldwide annual turnover, whichever is higher, for the most serious infringements [Art. 83]."
    },
    {
      chip: "stop ads",
      q: "Can I stop a company using my data for ads?",
      hit: "21",
      dense: [["6", "Lawfulness of processing", 0.6], ["7", "Conditions for consent", 0.57], ["22", "Automated decision-making, including profiling", 0.54],
              ["17", "Right to erasure", 0.5], ["13", "Information to be provided", 0.48], ["21", "Right to object", 0.46]],
      rerank: { "21": 9.4, "7": 3.8, "22": 2.6, "6": 1.1, "17": 0.4, "13": -1.8 },
      answer: "Yes. You can object at any time to processing for direct marketing, and your data must then no longer be processed for that purpose [Art. 21]."
    }
  ];

  window.HeroScenes.push({
    id: "rag",
    tab: "Legal RAG",
    title: "legal-rag · GDPR · bi-encoder → cross-encoder",
    hint: "pick a query",
    project: "legal-rag",
    name: "Legal RAG with re-ranking",
    metric: "right clause in Top-3 on 5/5 hard queries · +0.29 s",
    duration: 13000,
    create: function (stage, api) {
      stage.innerHTML =
        '<div class="rag">' +
          '<div class="rag__qs" role="group" aria-label="Pick a query">' +
            QUERIES.map(function (q, i) { return '<button type="button" data-q="' + i + '">' + q.chip + "</button>"; }).join("") +
          "</div>" +
          '<p class="rag__query"><span class="mono">query</span> <span class="rag__qt"></span></p>' +
          '<p class="rag__phase mono"></p>' +
          '<ol class="rag__list"></ol>' +
          '<div class="rag__ans"><span class="mono rag__ans-l">Qwen2.5-3B</span> <span class="rag__ans-t"></span></div>' +
        "</div>";
      var $ = function (s) { return stage.querySelector(s); };
      var list = $(".rag__list"), phase = $(".rag__phase"), qt = $(".rag__qt"), ans = $(".rag__ans"), ansT = $(".rag__ans-t");
      var btns = stage.querySelectorAll("[data-q]");
      var t = K.timers(), qi = 0;

      function render(items, scoreOf, hit) {
        list.innerHTML = items.map(function (it, i) {
          return '<li data-a="' + it[0] + '"' + (it[0] === hit ? ' class="is-target"' : "") + '>' +
            '<span class="rag__rk mono">' + (i + 1) + '</span><span class="rag__art mono">Art. ' + it[0] + '</span>' +
            '<span class="rag__t">' + K.esc(it[1]) + '</span><span class="rag__sc mono">' + scoreOf(it).toFixed(2) + "</span></li>";
        }).join("");
      }

      function rerank(q) {
        var items = Array.prototype.slice.call(list.children);
        var before = {};
        items.forEach(function (li) { before[li.getAttribute("data-a")] = li.getBoundingClientRect().top; });
        items.sort(function (a, b) { return q.rerank[b.getAttribute("data-a")] - q.rerank[a.getAttribute("data-a")]; });
        items.forEach(function (li, i) {
          list.appendChild(li);
          li.querySelector(".rag__rk").textContent = i + 1;
          li.querySelector(".rag__sc").textContent = q.rerank[li.getAttribute("data-a")].toFixed(1);
        });
        items.forEach(function (li) {
          var dy = before[li.getAttribute("data-a")] - li.getBoundingClientRect().top;
          li.style.transition = "none";
          li.style.transform = "translateY(" + dy + "px)";
        });
        void list.offsetHeight;
        items.forEach(function (li) {
          li.style.transition = "";
          li.style.transform = "";
        });
        var hitLi = list.querySelector('[data-a="' + q.hit + '"]');
        if (hitLi) hitLi.classList.add("is-hit");
      }

      function play(i) {
        t.clear();
        qi = i;
        var q = QUERIES[i];
        btns.forEach(function (b, k) { b.setAttribute("aria-pressed", String(k === i)); });
        ans.classList.remove("is-on"); ansT.textContent = "";
        render(q.dense, function (it) { return it[2]; }, q.hit);
        var rank = q.dense.map(function (d) { return d[0]; }).indexOf(q.hit) + 1;
        K.type(qt, q.q, 90, t);
        phase.innerHTML = '<span class="n">1</span> dense retrieval · MiniLM bi-encoder · 12 ms';
        t.after(900, function () { list.classList.add("is-shown"); });
        t.after(2300, function () {
          phase.innerHTML = '<span class="n">1</span> dense: right clause only at <b class="warn">#' + rank + "</b>";
        });
        t.after(3900, function () {
          phase.innerHTML = '<span class="n">2</span> cross-encoder re-ranks top-10 · <b class="ok">+0.29 s</b>';
          rerank(q);
        });
        t.after(5600, function () {
          phase.innerHTML = '<span class="n">3</span> answer from retrieved context only, with a citation';
          ans.classList.add("is-on");
          K.type(ansT, q.answer, 70, t);
        });
        t.after(11500, function () { list.classList.remove("is-shown"); });
        t.after(11900, function () { play((qi + 1) % QUERIES.length); });
      }

      btns.forEach(function (b, i) {
        b.addEventListener("click", function () { api.hold(); list.classList.remove("is-shown"); play(i); });
      });

      return {
        start: function () { play(qi); },
        stop: function () { t.clear(); }
      };
    }
  });
})();
