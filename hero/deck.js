/* Hero deck: stacks the scene cards, shuffles the front card to the back every few seconds,
   and lets visitors pick a demo from the tabs. Autoplay pauses on hover, focus or interaction. */
(function () {
  "use strict";
  var scenes = window.HeroScenes || [];
  var deck = document.getElementById("deck");
  var tabsEl = document.getElementById("deckTabs");
  var playBtn = document.getElementById("deckPlay");
  if (!deck || !scenes.length) return;

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = deck.parentElement;
  var cards = [], tabs = [], insts = [], order = scenes.map(function (_, i) { return i; });
  var pause = { hover: false, focus: false, user: reduce, hold: false, offscreen: false, hidden: document.hidden };
  var holdTimer = null, visible = true;

  function colors() {
    var cs = getComputedStyle(document.documentElement);
    function v(n) { return cs.getPropertyValue(n).trim(); }
    return {
      accent: v("--accent"), ink: v("--ink"), subtle: v("--ink-subtle"), tertiary: v("--ink-tertiary"),
      hairline: v("--hairline-strong"), surface: v("--surface-2"), live: v("--live"),
      mono: v("--font-mono") || "monospace", err: "#eb5757", warn: "#e8a55a"
    };
  }
  var api = {
    reduce: reduce,
    colors: colors,
    hold: function () {
      pause.hold = true; update();
      clearTimeout(holdTimer);
      holdTimer = setTimeout(function () { pause.hold = false; update(); }, 9000);
    }
  };

  scenes.forEach(function (s, i) {
    var card = document.createElement("article");
    card.className = "dcard";
    card.id = "demo-" + s.id;
    card.setAttribute("role", "tabpanel");
    card.setAttribute("aria-label", s.name + " demo");
    card.innerHTML =
      '<div class="dcard__bar"><span class="tl"></span><span class="tl"></span><span class="tl"></span>' +
        '<span class="dcard__title mono">' + s.title + "</span>" +
        (s.hint ? '<span class="dcard__hint mono">' + s.hint + "</span>" : "") +
      "</div>" +
      '<div class="dcard__stage"></div>' +
      '<div class="dcard__foot">' +
        '<div class="dcard__info"><b>' + s.name + "</b><span>" + s.metric + "</span></div>" +
        '<a class="dcard__link" href="#proj-' + s.project + '" data-project="' + s.project + '">How it works ↓</a>' +
      "</div>";
    deck.appendChild(card);
    cards.push(card);

    var tab = document.createElement("button");
    tab.type = "button";
    tab.className = "dtab";
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", card.id);
    tab.style.setProperty("--dur", (s.duration || 12000) + "ms");
    tab.innerHTML = "<span>" + s.tab + '</span><i class="dtab__fill"></i>';
    tab.addEventListener("click", function () { api.hold(); show(i); });
    tabsEl.appendChild(tab);
    tabs.push(tab);
  });

  function inst(i) {
    if (!insts[i]) insts[i] = scenes[i].create(cards[i].querySelector(".dcard__stage"), api) || {};
    return insts[i];
  }

  function layout() {
    order.forEach(function (ci, p) {
      var c = cards[ci];
      c.style.setProperty("--p", p);
      c.setAttribute("data-p", Math.min(p, 3));
      c.inert = p > 0;
      c.setAttribute("aria-hidden", String(p > 0));
    });
    tabs.forEach(function (tab, i) {
      var on = i === order[0];
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      tab.classList.remove("is-active");
      if (on) { void tab.offsetWidth; tab.classList.add("is-active"); }
    });
  }

  function runFront() {
    insts.forEach(function (x, i) { if (x && i !== order[0] && x.stop) x.stop(); });
    var front = inst(order[0]);
    if (visible && !document.hidden && front.start) front.start();
  }

  function show(i) {
    if (order[0] === i) return;
    var leaving = cards[order[0]];
    var forward = order[1] === i;
    while (order[0] !== i) order.push(order.shift());
    if (forward && !reduce) {
      leaving.classList.add("is-leaving");
      leaving.addEventListener("animationend", function () { leaving.classList.remove("is-leaving"); }, { once: true });
    }
    layout();
    runFront();
  }
  function next() { show(order[1]); }
  function prev() { show(order[order.length - 1]); }

  function update() {
    var reasons = Object.keys(pause).filter(function (k) { return pause[k]; });
    root.classList.toggle("is-paused", reasons.length > 0);
    root.setAttribute("data-paused-by", reasons.join(" "));
    if (playBtn) {
      playBtn.setAttribute("aria-pressed", String(pause.user));
      playBtn.setAttribute("aria-label", pause.user ? "Play demos" : "Pause demos");
      playBtn.classList.toggle("is-play", pause.user);
    }
  }

  // the active tab's fill bar is a CSS animation; when it finishes, move to the next card
  tabsEl.addEventListener("animationend", function (e) {
    if (e.target.classList.contains("dtab__fill") && e.target.parentElement.classList.contains("is-active")) next();
  });
  tabsEl.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") { api.hold(); next(); tabs[order[0]].focus(); e.preventDefault(); }
    if (e.key === "ArrowLeft") { api.hold(); prev(); tabs[order[0]].focus(); e.preventDefault(); }
  });
  if (playBtn) playBtn.addEventListener("click", function () { pause.user = !pause.user; update(); });

  deck.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") { pause.hover = true; update(); } });
  deck.addEventListener("pointerleave", function () { pause.hover = false; update(); });
  deck.addEventListener("pointerdown", function (e) { if (e.pointerType !== "mouse") api.hold(); });
  deck.addEventListener("focusin", function () { pause.focus = true; update(); });
  deck.addEventListener("focusout", function () { pause.focus = false; update(); });

  deck.addEventListener("click", function (e) {
    var a = e.target.closest(".dcard__link");
    if (!a) return;
    e.preventDefault();
    if (window.focusProject) window.focusProject(a.getAttribute("data-project"));
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      pause.offscreen = !visible; update();
      if (visible) runFront();
      else insts.forEach(function (x) { if (x && x.stop) x.stop(); });
    }, { threshold: 0.15 }).observe(deck);
  }
  document.addEventListener("visibilitychange", function () {
    pause.hidden = document.hidden; update();
    if (document.hidden) insts.forEach(function (x) { if (x && x.stop) x.stop(); });
    else runFront();
  });
  document.addEventListener("themechange", function () {
    insts.forEach(function (x) { if (x && x.theme) x.theme(); });
  });

  // ?demo=<id> opens the deck on that demo, e.g. ?demo=rag
  var want = new URLSearchParams(location.search).get("demo");
  scenes.forEach(function (s, i) { if (s.id === want) while (order[0] !== i) order.push(order.shift()); });

  layout();
  update();
  runFront();
})();
