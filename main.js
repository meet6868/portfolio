(function () {
  "use strict";
  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- theme switcher ---------- */
  var THEME_COLORS = { midnight: "#010102", terminal: "#161414", editorial: "#faf9f5", apple: "#f5f5f7" };
  function setTheme(name, save) {
    if (!THEME_COLORS[name]) name = "midnight";
    root.setAttribute("data-theme", name);
    document.querySelectorAll("[data-set-theme]").forEach(function (b) {
      b.setAttribute("aria-checked", String(b.getAttribute("data-set-theme") === name));
    });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_COLORS[name]);
    if (save) { try { localStorage.setItem("mg-theme", name); } catch (e) {} }
    document.dispatchEvent(new CustomEvent("themechange", { detail: name }));
  }
  document.querySelectorAll("[data-set-theme]").forEach(function (b) {
    b.addEventListener("click", function () { setTheme(b.getAttribute("data-set-theme"), true); });
  });
  setTheme(root.getAttribute("data-theme") || "midnight", false);

  /* ---------- toast ---------- */
  var toastEl = document.getElementById("toast"), toastTimer;
  window.showToast = function (msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2200);
  };

  /* ---------- projects ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var CAT_LABEL = { systems: "Systems", llm: "LLMs & RAG", ml: "ML research", build: "Build" };
  var grid = document.getElementById("projectGrid");
  if (grid && window.PROJECTS) {
    grid.innerHTML = window.PROJECTS.map(function (p, i) {
      var links = p.links.length
        ? p.links.map(function (l, j) {
            return '<a class="btn ' + (j === 0 ? "btn--primary" : "btn--ghost") + ' btn--sm" href="' + esc(l[1]) +
              '" target="_blank" rel="noopener">' + esc(l[0]) + " ↗</a>";
          }).join("")
        : '<span class="proj__private">source private</span>';
      return (
        '<article class="proj reveal' + (i === 0 ? " proj--wide" : "") + '" id="proj-' + p.id + '" data-cat="' + p.cat + '">' +
          '<div class="proj__top"><span class="tag">' + CAT_LABEL[p.cat] + '</span><span class="proj__meta">' +
            esc(p.dates) + " · " + esc(p.team) + "</span></div>" +
          "<h3>" + esc(p.title) + "</h3>" +
          '<p class="proj__summary">' + esc(p.summary) + "</p>" +
          '<div class="proj__metrics">' + p.metrics.map(function (m) {
            return "<div><b>" + esc(m[0]) + "</b><span>" + esc(m[1]) + "</span></div>";
          }).join("") + "</div>" +
          "<details><summary>How it works</summary><ul class=\"bullets\">" +
            p.bullets.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") +
          "</ul></details>" +
          '<div class="proj__foot"><ul class="chips">' + p.tech.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") +
          '</ul><div class="proj__links">' + links + "</div></div>" +
        "</article>"
      );
    }).join("");

    grid.addEventListener("pointermove", function (e) {
      var card = e.target.closest(".proj");
      if (!card) return;
      var r = card.getBoundingClientRect();
      card.style.setProperty("--mx", (e.clientX - r.left) + "px");
      card.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  }

  var filters = document.querySelectorAll(".filter");
  filters.forEach(function (f) {
    f.addEventListener("click", function () {
      var cat = f.getAttribute("data-filter");
      filters.forEach(function (x) {
        var on = x === f;
        x.classList.toggle("is-active", on);
        x.setAttribute("aria-selected", String(on));
      });
      layout(cat);
    });
  });

  // first card is wide on "All"; if an odd card is left alone in the last row, widen it too
  function layout(cat) {
    if (!grid) return;
    var shown = [];
    grid.querySelectorAll(".proj").forEach(function (card) {
      var show = cat === "all" || card.getAttribute("data-cat") === cat;
      card.classList.toggle("is-hidden", !show);
      card.classList.remove("proj--wide");
      if (show) { shown.push(card); card.classList.add("is-in"); }
    });
    var start = 0;
    if (cat === "all" && shown.length) { shown[0].classList.add("proj--wide"); start = 1; }
    if ((shown.length - start) % 2 === 1) shown[shown.length - 1].classList.add("proj--wide");
  }
  if (grid) {
    var shownInit = grid.querySelectorAll(".proj");
    if ((shownInit.length - 1) % 2 === 1) shownInit[shownInit.length - 1].classList.add("proj--wide");
  }

  // used by the hero deck: show a project card, open its details and flash it
  window.focusProject = function (id) {
    var card = document.getElementById("proj-" + id);
    if (!card) return;
    if (card.classList.contains("is-hidden")) document.querySelector('.filter[data-filter="all"]').click();
    card.classList.add("is-in");
    var d = card.querySelector("details");
    if (d) d.open = true;
    card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    card.classList.remove("is-flash"); void card.offsetWidth; card.classList.add("is-flash");
  };

  /* ---------- reveal on scroll ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el, i) {
      el.style.transitionDelay = (Math.min(i % 4, 3) * 60) + "ms";
      io.observe(el);
    });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ---------- count-up stats ---------- */
  function countUp(el) {
    var target = parseFloat(el.getAttribute("data-count"));
    var dec = parseInt(el.getAttribute("data-dec") || "0", 10);
    var start = null, dur = 1200;
    function step(ts) {
      if (!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * eased).toFixed(dec);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  if (!reduce) document.querySelectorAll("[data-count]").forEach(countUp);

  /* ---------- nav ---------- */
  var nav = document.querySelector(".nav");
  var onScroll = function () { nav.classList.toggle("is-scrolled", window.scrollY > 8); };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  var menuBtn = document.querySelector("[data-menu]");
  var links = document.querySelector(".nav__links");
  menuBtn.addEventListener("click", function () {
    var open = links.classList.toggle("is-open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });
  links.addEventListener("click", function (e) {
    if (e.target.tagName === "A") { links.classList.remove("is-open"); menuBtn.setAttribute("aria-expanded", "false"); }
  });

  // highlight the section in view
  var navLinks = Array.prototype.slice.call(links.querySelectorAll("a"));
  if ("IntersectionObserver" in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        navLinks.forEach(function (a) { a.classList.toggle("is-active", a.getAttribute("href") === "#" + e.target.id); });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    navLinks.forEach(function (a) {
      var s = document.querySelector(a.getAttribute("href"));
      if (s) spy.observe(s);
    });
  }

  /* ---------- copy email ---------- */
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      var text = b.getAttribute("data-copy");
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () { showToast("Email copied"); }, function () { showToast(text); });
      } else { showToast(text); }
    });
  });

  document.getElementById("year").textContent = new Date().getFullYear();
})();
