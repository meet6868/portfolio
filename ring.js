/* Hero animation: a consistent-hash ring with 5 nodes.
   Each key hashes to a point on the ring and is written to the next 3 nodes clockwise (N=3, W=2).
   Now and then a node fails: its writes go to a stand-in that keeps a hint (sloppy quorum),
   and the hints are handed back when the node recovers (hinted handoff). */
(function () {
  "use strict";
  var canvas = document.getElementById("ring");
  var logEl = document.getElementById("ringLog");
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext("2d");
  var TAU = Math.PI * 2;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var W = 0, H = 0, cx = 0, cy = 0, R = 0, dpr = 1;
  var colors = {};
  var running = false, visible = true, last = 0;

  var nodes = [0.15, 1.38, 2.55, 3.8, 5.05].map(function (a, i) {
    return { id: "n" + (i + 1), angle: a, up: true, flash: 0, hints: 0, vnodes: [] };
  });
  // a few virtual-node ticks per node, for texture (the real store uses 32)
  nodes.forEach(function (n, i) {
    for (var k = 0; k < 4; k++) n.vnodes.push((n.angle + (k + 1) * 1.17 + i * 0.37) % TAU);
  });

  var packets = [];
  var keys = [];
  var nextKey = 600, nextFail = 7000, recoverAt = 0, downNode = null;
  var keyNames = ["user:42", "cart:7f3", "sess:a19", "img:0c2", "doc:5b8", "feed:31", "post:9e", "inv:204", "geo:ind", "tok:77d"];

  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    function v(name) { return cs.getPropertyValue(name).trim(); }
    colors = {
      accent: v("--accent"), ink: v("--ink"), subtle: v("--ink-subtle"), tertiary: v("--ink-tertiary"),
      hairline: v("--hairline-strong"), surface: v("--surface-2"), live: v("--live"),
      mono: v("--font-mono") || "monospace", err: "#eb5757", warn: "#e8a55a"
    };
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width; H = rect.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W / 2; cy = H / 2;
    R = Math.min(W, H) * 0.34;
    if (!running) draw(0);
  }

  function pos(angle, r) {
    var a = angle - Math.PI / 2;
    return { x: cx + Math.cos(a) * (r || R), y: cy + Math.sin(a) * (r || R) };
  }

  function log(html) {
    if (!logEl) return;
    var line = document.createElement("div");
    line.innerHTML = html;
    logEl.appendChild(line);
    while (logEl.children.length > 4) logEl.removeChild(logEl.firstChild);
  }

  function preference(angle) {
    var sorted = nodes.slice().sort(function (a, b) {
      return ((a.angle - angle + TAU) % TAU) - ((b.angle - angle + TAU) % TAU);
    });
    var owners = sorted.slice(0, 3);
    var targets = [], hintFor = null;
    for (var i = 0; i < sorted.length && targets.length < 3; i++) {
      var n = sorted[i];
      if (n.up) targets.push({ node: n, hint: false });
    }
    owners.forEach(function (o) { if (!o.up) hintFor = o; });
    if (hintFor) targets[targets.length - 1].hint = true; // the stand-in beyond the owners keeps the hint
    return { targets: targets, hintFor: hintFor };
  }

  function spawnKey() {
    var angle = Math.random() * TAU;
    var name = keyNames[Math.floor(Math.random() * keyNames.length)];
    var pref = preference(angle);
    var key = { angle: angle, life: 1, name: name };
    keys.push(key);
    var acks = 0;
    pref.targets.forEach(function (t, i) {
      packets.push({
        from: pos(angle), to: pos(t.node.angle), t: -i * 0.06, speed: 1.3 + Math.random() * 0.4,
        kind: t.hint ? "warn" : "accent",
        arrive: function () {
          t.node.flash = 1;
          if (t.hint) t.node.hints++;
          acks++;
        }
      });
    });
    var ids = pref.targets.map(function (t) { return t.hint ? '<span class="warn">' + t.node.id + "*</span>" : t.node.id; });
    var line = '<span class="acc">PUT</span> ' + name + " → [" + ids.join(", ") + '] <span class="ok">ack 2/3 ✓</span>';
    if (pref.hintFor) line += ' <span class="warn">hint for ' + pref.hintFor.id + "</span>";
    log(line);
  }

  function failNode() {
    var candidates = nodes.filter(function (n) { return n.up; });
    downNode = candidates[Math.floor(Math.random() * candidates.length)];
    downNode.up = false;
    log('<span class="err">✗ ' + downNode.id + " unreachable</span> · gossip marks it DEAD · sloppy quorum on");
  }

  function recoverNode() {
    var n = downNode;
    n.up = true;
    var holders = nodes.filter(function (h) { return h.hints > 0 && h !== n; });
    var total = 0;
    holders.forEach(function (h) {
      total += h.hints;
      packets.push({
        from: pos(h.angle), to: pos(n.angle), t: 0, speed: 0.9, kind: "live",
        arrive: function () { n.flash = 1; }
      });
      h.hints = 0;
    });
    log('<span class="ok">✓ ' + n.id + " back</span> · hinted handoff delivered " + total + " key" + (total === 1 ? "" : "s"));
    downNode = null;
  }

  function curve(p, q, t) {
    // quadratic bezier bending toward the centre
    var mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
    var c = { x: mx + (cx - mx) * 0.55, y: my + (cy - my) * 0.55 };
    var u = 1 - t;
    return { x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, y: u * u * p.y + 2 * u * t * c.y + t * t * q.y, c: c };
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);

    // ring
    ctx.lineWidth = 1;
    ctx.strokeStyle = colors.hairline;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
    ctx.setLineDash([2, 5]);
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.62, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);

    // vnode ticks
    nodes.forEach(function (n) {
      n.vnodes.forEach(function (a) {
        var p1 = pos(a, R - 4), p2 = pos(a, R + 4);
        ctx.strokeStyle = n.up ? colors.tertiary : colors.err;
        ctx.globalAlpha = n.up ? 0.6 : 0.35;
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      });
    });
    ctx.globalAlpha = 1;

    // keys on the ring
    keys = keys.filter(function (k) { k.life -= dt * 0.45; return k.life > 0; });
    keys.forEach(function (k) {
      var p = pos(k.angle);
      ctx.globalAlpha = Math.max(k.life, 0);
      ctx.fillStyle = colors.accent;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = colors.accent;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.2 + (1 - k.life) * 14, 0, TAU); ctx.stroke();
      ctx.font = "10px " + colors.mono;
      ctx.fillStyle = colors.subtle;
      var lp = pos(k.angle, R + 36);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(k.name, lp.x, lp.y);
    });
    ctx.globalAlpha = 1;

    // packets
    packets = packets.filter(function (pk) {
      pk.t += dt * pk.speed;
      if (pk.t < 0) return true;
      var t = Math.min(pk.t, 1);
      var trail = curve(pk.from, pk.to, t);
      // faint path
      var col = colors[pk.kind];
      ctx.strokeStyle = col; ctx.globalAlpha = 0.18;
      ctx.beginPath(); ctx.moveTo(pk.from.x, pk.from.y); ctx.quadraticCurveTo(trail.c.x, trail.c.y, pk.to.x, pk.to.y); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(trail.x, trail.y, 2.6, 0, TAU); ctx.fill();
      if (pk.t >= 1) { pk.arrive(); return false; }
      return true;
    });

    // nodes
    nodes.forEach(function (n) {
      var p = pos(n.angle);
      n.flash = Math.max(0, n.flash - dt * 2.2);
      var r = 15 + n.flash * 4;
      ctx.fillStyle = colors.surface;
      ctx.strokeStyle = n.up ? (n.flash > 0.05 ? colors.accent : colors.hairline) : colors.err;
      ctx.lineWidth = n.up ? 1.5 : 1.5;
      if (!n.up) ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 1;
      ctx.font = "600 10.5px " + colors.mono;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = n.up ? colors.ink : colors.err;
      ctx.fillText(n.id, p.x, p.y + 0.5);
      if (n.hints > 0) {
        ctx.fillStyle = colors.warn;
        ctx.beginPath(); ctx.arc(p.x + 12, p.y - 12, 7, 0, TAU); ctx.fill();
        ctx.fillStyle = "#1a1a1a"; ctx.font = "700 9px " + colors.mono;
        ctx.fillText(String(n.hints), p.x + 12, p.y - 11.5);
      }
    });

    // centre label
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = colors.tertiary; ctx.font = "10px " + colors.mono;
    ctx.fillText("coordinator", cx, cy - 8);
    ctx.fillStyle = colors.subtle; ctx.font = "600 11px " + colors.mono;
    ctx.fillText(downNode ? "4/5 up · writes OK" : "5/5 up", cx, cy + 9);
  }

  function frame(now) {
    if (!running) return;
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    var ms = dt * 1000;
    nextKey -= ms; nextFail -= ms;
    if (nextKey <= 0) { spawnKey(); nextKey = 1000 + Math.random() * 700; }
    if (!downNode && nextFail <= 0) { failNode(); recoverAt = 5500; }
    if (downNode) { recoverAt -= ms; if (recoverAt <= 0) { recoverNode(); nextFail = 9000 + Math.random() * 4000; } }
    draw(dt);
    requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduce || !visible || document.hidden) return;
    running = true; last = performance.now();
    requestAnimationFrame(frame);
  }
  function stop() { running = false; }

  readColors();
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener("resize", resize);

  if (reduce) {
    spawnKey(); packets.forEach(function (p) { p.t = 0.6; });
    draw(0);
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      visible ? start() : stop();
    }).observe(canvas);
  }
  document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
  document.addEventListener("themechange", function () {
    readColors();
    if (!running) draw(0);
  });
  start();
})();
