/* ISRO experience banner: a small mission animation.
   A rocket lifts off, drops its booster and deploys a weather satellite into orbit. The satellite
   scans the Earth; storm cells form below it and get flagged, like convective initiation detection
   on INSAT-3D data. Starts when the card scrolls into view; "Launch again" replays it. */
(function () {
  "use strict";
  var canvas = document.getElementById("isroSky");
  var K = window.HeroKit;
  if (!canvas || !K) return;
  var replay = document.getElementById("isroReplay");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TAU = Math.PI * 2;
  var W = 0, H = 0, R = 0, Ro = 0, cx = 0, cy = 0, colors = {};
  var running = false, visible = false, last = 0, t = 0, launched = false;
  var stars = [], smoke = [], cells = [], booster = null, sat = null, cellTimer = 0, detections = 0;

  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    function v(n) { return cs.getPropertyValue(n).trim(); }
    colors = {
      accent: v("--accent"), ink: v("--ink"), subtle: v("--ink-subtle"), tertiary: v("--ink-tertiary"),
      surface: v("--surface-2"), surface3: v("--surface-3"), canvas: v("--canvas"), live: v("--live"),
      mono: v("--font-mono") || "monospace",
      light: document.documentElement.getAttribute("data-theme") === "editorial" || document.documentElement.getAttribute("data-theme") === "apple"
    };
  }

  var ctx = K.fitCanvas(canvas, function (w, h) {
    W = w; H = h;
    R = Math.max(W, 700) * 0.95;
    cx = W / 2; cy = H * 0.74 + R;
    Ro = R + H * 0.46;
    stars = [];
    for (var i = 0; i < Math.round(W / 9); i++) stars.push({ x: Math.random() * W, y: Math.random() * H * 0.7, r: Math.random() * 1.2 + 0.3, p: Math.random() * TAU });
    if (!running) draw(0);
  });

  /* ---------- geometry ---------- */
  function surf(x) { return cy - Math.sqrt(Math.max(R * R - (x - cx) * (x - cx), 0)); }
  function onCircle(theta, r) { return { x: cx + r * Math.sin(theta), y: cy - r * Math.cos(theta) }; }
  function thetaAt(x, r) { return Math.asin(Math.max(-1, Math.min(1, (x - cx) / r))); }
  // half-width of the Earth arc that is visible above the bottom edge
  function visibleHalf() { var dy = cy - (H - 12); return Math.sqrt(Math.max(R * R - dy * dy, 0)); }
  function padPos() { var x = Math.max(cx - visibleHalf() + Math.min(60, W * 0.08), 34); return { x: x, y: surf(x) }; }
  function insertX() { return Math.min(padPos().x + W * 0.32, W * 0.62); }
  function orbitInsert() { return onCircle(thetaAt(insertX(), Ro), Ro); }
  function bez(p0, c1, c2, p1, u) {
    var a = 1 - u;
    return {
      x: a * a * a * p0.x + 3 * a * a * u * c1.x + 3 * a * u * u * c2.x + u * u * u * p1.x,
      y: a * a * a * p0.y + 3 * a * a * u * c1.y + 3 * a * u * u * c2.y + u * u * u * p1.y
    };
  }
  function ascent(u) {
    var p0 = padPos(), p1 = orbitInsert();
    var c1 = { x: p0.x, y: p0.y - H * 0.55 }, c2 = { x: p1.x - W * 0.16, y: p1.y + 4 };
    var p = bez(p0, c1, c2, p1, u), q = bez(p0, c1, c2, p1, Math.min(u + 0.01, 1));
    p.a = Math.atan2(q.x - p.x, -(q.y - p.y));
    return p;
  }

  /* ---------- timeline (seconds) ---------- */
  var T_COUNT = 1.4, T_ASCENT = 4.2, T_SEP = 0.55, T_DEPLOY = 0.9;
  function phase() {
    if (!launched) return "pad";
    if (t < T_COUNT) return "count";
    if (t < T_COUNT + T_ASCENT) return "ascent";
    if (t < T_COUNT + T_ASCENT + T_DEPLOY) return "deploy";
    return "orbit";
  }

  function reset() {
    t = 0; smoke = []; cells = []; booster = null; sat = null; cellTimer = 0; detections = 0;
    launched = true;
  }

  /* ---------- drawing ---------- */
  function drawRocket(p, a, scale, flame, hasBooster) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a);
    ctx.scale(scale, scale);
    if (flame > 0) {
      var f = 10 + Math.random() * 6 * flame;
      var g = ctx.createLinearGradient(0, 14, 0, 14 + f * 1.8);
      g.addColorStop(0, "rgba(255,226,140,0.95)"); g.addColorStop(0.45, "rgba(255,128,58,0.85)"); g.addColorStop(1, "rgba(255,90,40,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-4.5, 14); ctx.quadraticCurveTo(0, 14 + f * 2.2, 4.5, 14); ctx.closePath(); ctx.fill();
    }
    // body
    ctx.fillStyle = colors.light ? "#f4f4f2" : "#e9ecf2";
    ctx.strokeStyle = colors.light ? "#8a8f98" : "#5b6170";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.bezierCurveTo(5, -13, 5.5, -8, 5.5, -4); ctx.lineTo(5.5, 14); ctx.lineTo(-5.5, 14); ctx.lineTo(-5.5, -4);
    ctx.bezierCurveTo(-5.5, -8, -5, -13, 0, -20); ctx.closePath(); ctx.fill(); ctx.stroke();
    // accent band + window
    ctx.fillStyle = colors.accent; ctx.fillRect(-5.5, 2, 11, 2.6);
    ctx.beginPath(); ctx.arc(0, -7, 2, 0, TAU); ctx.fill();
    // fins
    ctx.fillStyle = colors.accent;
    ctx.beginPath(); ctx.moveTo(-5.5, 7); ctx.lineTo(-9.5, 15); ctx.lineTo(-5.5, 14); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(5.5, 7); ctx.lineTo(9.5, 15); ctx.lineTo(5.5, 14); ctx.closePath(); ctx.fill();
    // strap-on boosters
    if (hasBooster) {
      ctx.fillStyle = colors.light ? "#d9dbe0" : "#c3c8d3";
      [-8.2, 8.2].forEach(function (x) {
        ctx.beginPath(); ctx.moveTo(x - 2, 14); ctx.lineTo(x - 2, 0); ctx.quadraticCurveTo(x, -5, x + 2, 0); ctx.lineTo(x + 2, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      });
    }
    ctx.restore();
  }

  function drawSat(p, a, glow) {
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(a);
    ctx.strokeStyle = colors.tertiary; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.stroke();
    ctx.fillStyle = colors.accent; ctx.globalAlpha = 0.85;
    ctx.fillRect(-17, -4, 9, 8); ctx.fillRect(8, -4, 9, 8);
    ctx.globalAlpha = 0.35; ctx.strokeStyle = colors.canvas;
    for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-14 + i * 3, -4); ctx.lineTo(-14 + i * 3, 4); ctx.stroke(); ctx.beginPath(); ctx.moveTo(11 + i * 3, -4); ctx.lineTo(11 + i * 3, 4); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = colors.light ? "#e6c36a" : "#f0c766";
    ctx.fillRect(-4, -5, 8, 10);
    ctx.fillStyle = colors.ink; ctx.beginPath(); ctx.arc(0, 6.5, 1.6, 0, TAU); ctx.fill();
    if (glow > 0) { ctx.globalAlpha = glow; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(-12, -3, 1.4, 0, TAU); ctx.fill(); }
    ctx.restore();
  }

  function draw(dt) {
    if (!W) return;
    ctx.clearRect(0, 0, W, H);

    // stars
    stars.forEach(function (s) {
      s.p += dt * 1.6;
      ctx.globalAlpha = (colors.light ? 0.18 : 0.5) * (0.6 + 0.4 * Math.sin(s.p));
      ctx.fillStyle = colors.ink;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
    });
    ctx.globalAlpha = 1;

    // orbit path
    ctx.strokeStyle = colors.tertiary; ctx.globalAlpha = 0.45; ctx.setLineDash([2, 6]);
    ctx.beginPath(); ctx.arc(cx, cy, Ro, -Math.PI / 2 - 1.2, -Math.PI / 2 + 1.2); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;

    // earth
    var eg = ctx.createRadialGradient(cx, cy - R, 10, cx, cy - R * 0.6, R);
    eg.addColorStop(0, colors.surface3); eg.addColorStop(1, colors.surface);
    ctx.save();
    ctx.shadowColor = colors.accent; ctx.shadowBlur = 24;
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = colors.accent; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2 - 1.3, -Math.PI / 2 + 1.3); ctx.stroke();
    ctx.lineWidth = 1; ctx.globalAlpha = 0.12;
    for (var k = 1; k <= 3; k++) { ctx.beginPath(); ctx.arc(cx, cy, R - k * 18, -Math.PI / 2 - 1.3, -Math.PI / 2 + 1.3); ctx.stroke(); }
    ctx.globalAlpha = 1;

    var ph = phase();
    var pad = padPos();

    // launch pad tower
    ctx.strokeStyle = colors.tertiary; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.x - 14, pad.y); ctx.lineTo(pad.x - 14, pad.y - 38); ctx.lineTo(pad.x - 8, pad.y - 38); ctx.stroke();
    for (var j = 0; j < 4; j++) { ctx.beginPath(); ctx.moveTo(pad.x - 17, pad.y - 8 - j * 8); ctx.lineTo(pad.x - 11, pad.y - 4 - j * 8); ctx.stroke(); }

    // smoke
    smoke = smoke.filter(function (s) { s.life -= dt * 0.55; s.r += dt * 9; s.y += s.vy * dt; s.x += s.vx * dt; return s.life > 0; });
    smoke.forEach(function (s) {
      ctx.globalAlpha = s.life * (colors.light ? 0.35 : 0.22);
      ctx.fillStyle = colors.subtle;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
    });
    ctx.globalAlpha = 1;

    // storm cells (convective initiation)
    cells = cells.filter(function (c) { c.age += dt; return c.age < 7.5; });
    cells.forEach(function (c) {
      var g = Math.min(c.age / 3.2, 1), fade = c.age > 6.2 ? Math.max(0, 1 - (c.age - 6.2) / 1.3) : 1;
      var p = onCircle(c.th, R + 4);
      ctx.globalAlpha = 0.55 * fade;
      ctx.fillStyle = colors.light ? "#9aa3b2" : "#dfe5ef";
      [[0, 0, 1], [-0.9, 0.35, 0.7], [0.9, 0.35, 0.75], [0.3, -0.5, 0.65]].forEach(function (b) {
        ctx.beginPath(); ctx.arc(p.x + b[0] * 7 * g, p.y + b[1] * 6 * g - 2, (2 + 6 * g) * b[2], 0, TAU); ctx.fill();
      });
      if (c.hit) {
        c.ring += dt;
        ctx.globalAlpha = fade;
        ctx.strokeStyle = colors.live; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(p.x, p.y - 2, 15 + Math.min(c.ring, 0.4) * 10, 0, TAU); ctx.stroke();
        ctx.lineWidth = 1;
        ctx.font = "600 9.5px " + colors.mono; ctx.textAlign = "center"; ctx.fillStyle = colors.live;
        ctx.fillText("CI ✓", p.x, p.y - 26);
      }
    });
    ctx.globalAlpha = 1;

    // rocket
    if (ph === "pad" || ph === "count") {
      drawRocket({ x: pad.x, y: pad.y - 15 }, 0, 1, ph === "count" ? 0.4 : 0, true);
      if (ph === "count") {
        ctx.font = "700 14px " + colors.mono; ctx.fillStyle = colors.accent; ctx.textAlign = "center";
        ctx.fillText("T-" + Math.max(1, Math.ceil(T_COUNT - t)), pad.x + 28, pad.y - 30);
      }
    } else if (ph === "ascent") {
      var u = Math.pow((t - T_COUNT) / T_ASCENT, 1.5);
      var rp = ascent(u);
      var hasB = u < 0.42;
      if (!hasB && !booster) booster = { x: rp.x, y: rp.y, a: rp.a, vx: -14, vy: 22, life: 1 };
      drawRocket(rp, rp.a, 1 - u * 0.25, 1, hasB);
      if (Math.random() < 0.8) {
        var back = { x: rp.x - Math.sin(rp.a) * 18, y: rp.y + Math.cos(rp.a) * 18 };
        smoke.push({ x: back.x, y: back.y, r: 2 + Math.random() * 2, life: 1, vx: (Math.random() - 0.5) * 6, vy: 4 + Math.random() * 4 });
      }
    } else if (ph === "deploy") {
      var k2 = (t - T_COUNT - T_ASCENT) / T_DEPLOY, ip = orbitInsert(), th0 = thetaAt(insertX(), Ro);
      drawRocket({ x: ip.x + k2 * 18, y: ip.y + k2 * 10 }, th0 + Math.PI / 2 + k2 * 0.6, 0.75, 0, false);
      drawSat(ip, th0, 0);
      sat = { th: th0 };
    }
    if (booster) {
      booster.life -= dt * 0.6; booster.x += booster.vx * dt; booster.y += booster.vy * dt; booster.a -= dt * 1.4;
      if (booster.life <= 0) booster = null;
      else {
        ctx.save(); ctx.globalAlpha = booster.life; ctx.translate(booster.x, booster.y); ctx.rotate(booster.a);
        ctx.fillStyle = colors.light ? "#d9dbe0" : "#c3c8d3"; ctx.fillRect(-2, -7, 4, 14);
        ctx.restore(); ctx.globalAlpha = 1;
      }
    }

    // satellite in orbit, scanning
    if (ph === "orbit" && sat) {
      sat.th += dt * 0.055;
      var thMax = thetaAt(W + 30, Ro), thMin = thetaAt(-30, Ro);
      if (sat.th > thMax) sat.th = thMin;
      var sp = onCircle(sat.th, Ro);
      var f1 = onCircle(sat.th - 0.045, R), f2 = onCircle(sat.th + 0.045, R);
      var bg = ctx.createLinearGradient(sp.x, sp.y, sp.x, f1.y);
      bg.addColorStop(0, "rgba(0,0,0,0)");
      ctx.globalAlpha = 0.16; ctx.fillStyle = colors.accent;
      ctx.beginPath(); ctx.moveTo(sp.x, sp.y); ctx.lineTo(f1.x, f1.y); ctx.lineTo(f2.x, f2.y); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      drawSat(sp, sat.th, 0.5 + 0.5 * Math.sin(t * 3));
      ctx.font = "9.5px " + colors.mono; ctx.fillStyle = colors.subtle; ctx.textAlign = "center";
      ctx.fillText("INSAT-3D", sp.x, sp.y - 16);

      cellTimer -= dt;
      if (cellTimer <= 0) {
        cellTimer = 1.3 + Math.random() * 1.2;
        var ahead = sat.th + 0.05 + Math.random() * 0.22;
        if (ahead < thetaAt(Math.min(cx + visibleHalf() - 36, W - 24), R)) cells.push({ th: ahead, age: 0, hit: false, ring: 0 });
      }
      cells.forEach(function (c) {
        if (!c.hit && c.age > 1.2 && Math.abs(c.th - sat.th) < 0.045) { c.hit = true; detections++; }
      });
    }

    // HUD
    ctx.textAlign = "left"; ctx.font = "600 10.5px " + colors.mono; ctx.fillStyle = colors.subtle;
    var label = { pad: "LAUNCH PAD · ready", count: "COUNTDOWN", ascent: "ASCENT · " + (booster || (ph === "ascent" && t - T_COUNT > T_ASCENT * 0.55) ? "booster separation" : "liftoff"),
      deploy: "ORBIT INSERTION · satellite deployed", orbit: "WEATHER WATCH · convective initiation" }[ph];
    ctx.fillText(label, 16, 22);
    ctx.font = "10px " + colors.mono; ctx.fillStyle = colors.tertiary;
    var narrow = W < 520;
    ctx.fillText(ph === "orbit"
      ? "storm cells flagged: " + detections + (narrow ? " · LSTM ~75%" : " · LSTM ~75% accuracy (validated vs DPR)")
      : (narrow ? "ISRO SAC · Dec 2023 — Mar 2024" : "ISRO · Space Application Center · Dec 2023 — Mar 2024"), 16, 38);
  }

  function frame(now) {
    if (!running) return;
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (launched) t += dt;
    draw(dt);
    requestAnimationFrame(frame);
  }
  function start() {
    if (running || reduce) return;
    running = true; last = performance.now();
    requestAnimationFrame(frame);
  }
  function stop() { running = false; }

  readColors();
  if (reduce) {
    // static frame: satellite already in orbit over a flagged storm
    launched = true; t = 99; sat = { th: 0.02 };
    cells = [{ th: 0.03, age: 3, hit: true, ring: 1 }]; detections = 1;
    setTimeout(function () { draw(0); }, 50);
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) { if (!launched && !reduce) reset(); start(); } else stop();
    }, { threshold: 0.35 }).observe(canvas);
  } else { reset(); start(); }
  document.addEventListener("visibilitychange", function () { document.hidden ? stop() : (visible && start()); });
  document.addEventListener("themechange", function () { readColors(); if (!running) draw(0); });
  if (replay) replay.addEventListener("click", function () { reduce ? draw(0) : (reset(), start()); });
})();
