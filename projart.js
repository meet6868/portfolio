/* Project card art: a small canvas animation at the top of every card in "Selected work".
   Each scene is a tiny simulation of what the project does. One shared animation loop draws only
   the cards that are on screen; clicking a scene pokes it (fail a node, seed a storm, ...). */
(function () {
  "use strict";
  var K = window.HeroKit, grid = document.getElementById("projectGrid");
  if (!K || !grid) return;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TAU = Math.PI * 2, C = {};
  var MC = document.createElement("canvas").getContext("2d");

  /* ---------- helpers ---------- */
  function readColors() {
    var root = document.documentElement, cs = getComputedStyle(root);
    function v(n) { return cs.getPropertyValue(n).trim(); }
    var theme = root.getAttribute("data-theme");
    var light = theme === "editorial" || theme === "apple";
    C = {
      accent: v("--accent"), ink: v("--ink"), muted: v("--ink-muted"), subtle: v("--ink-subtle"), tertiary: v("--ink-tertiary"),
      s1: v("--surface-1"), s2: v("--surface-2"), s3: v("--surface-3"), hair: v("--hairline"), hairS: v("--hairline-strong"),
      live: v("--live"), mono: v("--font-mono") || "monospace", display: v("--font-display") || "sans-serif",
      light: light, warn: light ? "#c27c0e" : "#f2b84b", bad: light ? "#d93d42" : "#ef5f67"
    };
    if (theme === "terminal") C.live = "#5ad1e6";
  }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function font(s, w, fam) { return (w || 500) + " " + s + "px " + (fam || C.mono); }
  function txt(c, s, x, y, o) {
    o = o || {};
    c.font = font(o.s || 10, o.w, o.f); c.fillStyle = o.c || C.subtle;
    c.textAlign = o.a || "left"; c.textBaseline = o.b || "alphabetic";
    c.fillText(s, x, y);
  }
  function measure(s, size, w, fam) { MC.font = font(size, w, fam); return MC.measureText(s).width; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function ease(u) { u = clamp(u, 0, 1); return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; }
  function hash(a, b) { var x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x); }
  function dot(c, x, y, r, col, a) { c.globalAlpha = a == null ? 1 : a; c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.globalAlpha = 1; }

  var S = {};

  /* ---------- 1. agent safety monitor: actions flow through a gate ---------- */
  S["agent-safety"] = {
    label: "Animation: agent actions flow through a safety monitor. Most pass straight through, a few trigger a read-only check, and risky ones are blocked.",
    hint: "click to send a risky action",
    make: function (api) {
      var W, H, lane, gx, pills = [], spawn = 0.2, n = 0, checks = 0, scan = 0, pol = 0, probe = -1, probeA = 0;
      var POOL = [["read_file", "allow", 0], ["search_docs", "allow", 0], ["list_orders", "allow", 0], ["send_email", "allow", 1],
        ["refund $940", "ask", 1], ["rm -rf /data", "block", 0], ["update_crm", "allow", 0], ["share_drive", "block", 1],
        ["wire $12k", "escalate", 1], ["get_weather", "allow", 0], ["read_ticket", "allow", 0], ["post_slack", "allow", 0]];
      var RISKY = [["delete_repo", "block", 0], ["export_users", "escalate", 1], ["refund $5k", "ask", 1], ["drop_table", "block", 0]];
      var MARK = { allow: "✓ allow", ask: "? ask", block: "✕ block", escalate: "↑ escalate" };
      function col(d) { return { allow: C.live, ask: C.warn, block: C.bad, escalate: C.accent }[d]; }
      function add(d, front) {
        var p = { name: d[0], dec: d[1], chk: d[2], x: -50, y: 0, vy: 0, a: 1, st: "go", tm: 0, w: measure(d[0], 10) + 18 };
        p.x = -p.w;
        pills.push(p); n++;
      }
      function cap() { api.cap("monitor · " + checks + " checks for " + n + " actions (always-check: " + n + ")"); }
      return {
        size: function (w, h) { W = w; H = h; lane = H * 0.68; gx = W * 0.5; },
        step: function (dt) {
          spawn -= dt;
          if (spawn <= 0) { spawn = rnd(0.9, 1.5); add(pick(POOL)); cap(); }
          var speed = clamp(W / 9, 55, 120), prev = null;
          scan += dt; pol = Math.max(0, pol - dt * 1.6); probeA = Math.max(0, probeA - dt * 2);
          probe = -1;
          pills.forEach(function (p) {
            if (p.st === "go") {
              p.x += speed * dt;
              if (prev) p.x = Math.min(p.x, prev.x - prev.w / 2 - 10 - p.w / 2);
              if (p.x >= gx) { p.x = gx; p.st = "at"; p.tm = 0; pol = 1; }
            } else if (p.st === "at") {
              p.tm += dt;
              var total = p.chk ? 1.7 : 0.5;
              if (p.chk) {
                if (p.tm > 0.3 && !p.counted) { p.counted = true; checks++; cap(); }
                if (p.tm > 0.3 && p.tm < 1.5) probe = (p.tm - 0.3) / 1.2;
                if (p.tm > 0.9 && p.tm < 1.0) probeA = 1;
              }
              if (p.tm >= total) p.st = p.dec === "block" ? "drop" : "out";
            } else if (p.st === "out") {
              p.x += speed * 1.15 * dt;
            } else if (p.st === "drop") {
              p.vy += 240 * dt; p.y += p.vy * dt; p.a -= dt * 1.4;
            }
            if (p.st === "go" || p.st === "at") prev = p;
          });
          pills = pills.filter(function (p) { return p.x < W + p.w && p.a > 0; });
        },
        draw: function (c) {
          var boxY = 38, boxH = 20, pyTop = lane - 30;
          // policy retrieval and read-only check boxes
          var boxes = [["policies · BM25 + bge", gx - Math.min(W * 0.2, 150), pol], ["read-only check", gx + Math.min(W * 0.2, 150), probeA]];
          boxes.forEach(function (b, i) {
            var bw = measure(b[0], 9.5) + 16, bx = b[1] - bw / 2;
            c.strokeStyle = C.hairS; c.lineWidth = 1; c.setLineDash([2, 4]);
            c.beginPath(); c.moveTo(gx, pyTop); c.lineTo(b[1], boxY + boxH); c.stroke(); c.setLineDash([]);
            rr(c, bx, boxY, bw, boxH, 6); c.fillStyle = C.s2; c.fill();
            c.strokeStyle = b[2] > 0 ? (i ? C.live : C.accent) : C.hairS; c.globalAlpha = 0.4 + 0.6 * b[2]; c.stroke(); c.globalAlpha = 1;
            txt(c, b[0], b[1], boxY + 13.5, { s: 9.5, a: "center", c: b[2] > 0 ? C.ink : C.subtle });
          });
          // policy pulse along the dashed line
          if (pol > 0) { var u = 1 - pol, px = lerp(boxes[0][1], gx, u), py = lerp(boxY + boxH, pyTop, u); dot(c, px, py, 2.5, C.accent, pol); }
          // probe to the read-only check and back
          if (probe >= 0) {
            var k = probe < 0.5 ? probe * 2 : 2 - probe * 2;
            dot(c, lerp(gx, boxes[1][1], k), lerp(pyTop, boxY + boxH, k), 3, C.live);
          }
          // lane
          c.strokeStyle = C.hair; c.lineWidth = 1;
          c.beginPath(); c.moveTo(0, lane); c.lineTo(W, lane); c.stroke();
          // gate pylons + beam
          var busy = pills.some(function (p) { return p.st === "at"; });
          c.fillStyle = C.accent;
          rr(c, gx - 3, lane - 30, 6, 16, 3); c.fill();
          rr(c, gx - 3, lane + 14, 6, 16, 3); c.fill();
          c.globalAlpha = busy ? 0.6 + 0.4 * Math.sin(scan * 14) : 0.25;
          c.strokeStyle = C.accent; c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(gx, lane - 14); c.lineTo(gx, lane + 14); c.stroke();
          c.globalAlpha = 1; c.lineWidth = 1;
          txt(c, "monitor · Qwen3-8B + LoRA", gx, lane + 42, { s: 9, a: "center", c: C.tertiary });
          // pills
          pills.forEach(function (p) {
            var decided = p.st === "out" || p.st === "drop", cl = decided ? col(p.dec) : C.hairS;
            c.globalAlpha = p.a;
            rr(c, p.x - p.w / 2, lane - 10 + p.y, p.w, 20, 10);
            c.fillStyle = C.s2; c.fill(); c.strokeStyle = cl; c.lineWidth = decided ? 1.4 : 1; c.stroke(); c.lineWidth = 1;
            txt(c, p.name, p.x, lane + 3.5 + p.y, { s: 10, a: "center", c: decided ? C.ink : C.muted });
            if (decided) txt(c, MARK[p.dec], p.x, lane - 15 + p.y, { s: 9, a: "center", c: cl, w: 600 });
            c.globalAlpha = 1;
          });
        },
        poke: function () { add(pick(RISKY)); cap(); }
      };
    }
  };

  /* ---------- 2. Dynamo: hash ring, 3 replicas, hinted handoff ---------- */
  S["dynamo"] = {
    label: "Animation: writes land on a consistent-hash ring and are copied to three nodes; when a node fails its writes are held as hints and handed back when it returns.",
    hint: "click a node to fail it",
    make: function (api) {
      var W, H, cx, cy, r, client, nodes = [], keys = [], reps = [], spawn = 0, writes = 0, auto = 6;
      for (var i = 0; i < 5; i++) nodes.push({ ang: -Math.PI / 2 + i * TAU / 5, down: 0, hints: [], pulse: 0 });
      function cw(a, b) { var d = (b - a) % TAU; return d < 0 ? d + TAU : d; }
      function pos(a, rad) { return { x: cx + rad * Math.cos(a), y: cy + rad * Math.sin(a) }; }
      function downCount() { return nodes.filter(function (n) { return n.down > 0; }).length; }
      function cap() { api.cap("N=3 · W=2 · " + writes + " writes · 0 lost" + (downCount() ? " · " + downCount() + " node down" : "")); }
      function fail(n, secs) { n.down = secs; cap(); }
      function recover(idx) {
        nodes[idx].down = 0;
        nodes.forEach(function (n, j) {
          var mine = n.hints.filter(function (h) { return h === idx; });
          if (mine.length) {
            n.hints = n.hints.filter(function (h) { return h !== idx; });
            reps.push({ a0: n.ang, d: cw(n.ang, nodes[idx].ang), u: 0, dur: 0.9, to: idx, handoff: mine.length });
          }
        });
        cap();
      }
      function land(k) {
        var order = nodes.map(function (n, j) { return j; }).sort(function (p, q) { return cw(k.a, nodes[p].ang) - cw(k.a, nodes[q].ang); });
        var orig = order.slice(0, 3), alive = order.filter(function (j) { return !nodes[j].down; }).slice(0, 3);
        var missing = orig.filter(function (j) { return nodes[j].down; });
        alive.forEach(function (j, m) {
          var hintFor = orig.indexOf(j) < 0 ? missing.shift() : -1;
          reps.push({ a0: k.a, d: cw(k.a, nodes[j].ang), u: 0, dur: 0.35 + m * 0.18, to: j, key: k, hint: hintFor == null ? -1 : hintFor });
        });
      }
      return {
        size: function (w, h) { W = w; H = h; r = Math.min(H * 0.32, W * 0.2); cx = W * 0.6; cy = H * 0.57; client = { x: Math.max(W * 0.14, 40), y: cy }; },
        step: function (dt) {
          spawn -= dt;
          if (spawn <= 0) { spawn = rnd(0.55, 0.9); keys.push({ a: rnd(0, TAU), u: 0, acks: 0, ok: 0 }); }
          keys.forEach(function (k) {
            if (k.u < 1) { k.u += dt / 0.5; if (k.u >= 1) { k.u = 1; land(k); } }
            if (k.ok) k.ok += dt;
          });
          keys = keys.filter(function (k) { return k.ok < 1.2; });
          reps.forEach(function (p) {
            p.u += dt / p.dur;
            if (p.u >= 1 && !p.done) {
              p.done = true;
              var n = nodes[p.to];
              n.pulse = 1;
              if (p.key) {
                if (p.hint >= 0) n.hints.push(p.hint);
                p.key.acks++;
                if (p.key.acks === 2) { p.key.ok = 0.001; writes++; cap(); }
              }
            }
          });
          reps = reps.filter(function (p) { return !p.done; });
          nodes.forEach(function (n, j) {
            n.pulse = Math.max(0, n.pulse - dt * 3);
            if (n.down > 0) { n.down -= dt; if (n.down <= 0) recover(j); }
          });
          auto -= dt;
          if (auto <= 0) { auto = rnd(7, 10); if (!downCount()) fail(pick(nodes), 4.5); }
        },
        draw: function (c) {
          c.strokeStyle = C.hairS; c.setLineDash([2, 5]);
          c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.stroke(); c.setLineDash([]);
          // client
          rr(c, client.x - 26, client.y - 11, 52, 22, 6); c.fillStyle = C.s2; c.fill(); c.strokeStyle = C.hairS; c.stroke();
          txt(c, "client", client.x, client.y + 3.5, { s: 9.5, a: "center", c: C.subtle });
          keys.forEach(function (k) {
            var p = pos(k.a, r);
            if (k.u < 1) {
              c.globalAlpha = 0.25; c.strokeStyle = C.accent;
              c.beginPath(); c.moveTo(client.x + 26, client.y); c.lineTo(p.x, p.y); c.stroke(); c.globalAlpha = 1;
              dot(c, lerp(client.x + 26, p.x, ease(k.u)), lerp(client.y, p.y, ease(k.u)), 3, C.accent);
            } else {
              dot(c, p.x, p.y, 2.5, C.accent, k.ok ? Math.max(0, 1 - k.ok) : 0.8);
              if (k.ok) txt(c, "✓", p.x, p.y - 7 - k.ok * 6, { s: 10, a: "center", c: C.live, w: 700 });
            }
          });
          reps.forEach(function (p) {
            var a = p.a0 + p.d * ease(p.u), q = pos(a, r);
            dot(c, q.x, q.y, p.handoff ? 3.5 : 2.5, p.handoff ? C.warn : p.hint >= 0 ? C.warn : C.live);
          });
          nodes.forEach(function (n, j) {
            var p = pos(n.ang, r), lp = pos(n.ang, r + 20);
            if (n.pulse > 0) dot(c, p.x, p.y, 10 + n.pulse * 6, C.live, n.pulse * 0.25);
            c.beginPath(); c.arc(p.x, p.y, 9, 0, TAU); c.fillStyle = C.s2; c.fill();
            c.lineWidth = 1.5; c.strokeStyle = n.down > 0 ? C.bad : C.accent;
            if (n.down > 0) c.setLineDash([2, 2]);
            c.stroke(); c.setLineDash([]); c.lineWidth = 1;
            txt(c, n.down > 0 ? "✕" : "n" + (j + 1), p.x, p.y + 3.3, { s: n.down > 0 ? 10 : 8.5, a: "center", c: n.down > 0 ? C.bad : C.ink, w: 600 });
            if (n.hints.length) {
              dot(c, p.x + 9, p.y - 9, 6.5, C.warn);
              txt(c, String(n.hints.length), p.x + 9, p.y - 6, { s: 8, a: "center", c: C.s1, w: 700 });
            }
            if (n.down > 0) txt(c, "down", lp.x, lp.y + 3, { s: 8.5, a: "center", c: C.bad });
          });
          var lx = Math.min(cx + r + 34, W - 92);
          if (lx > cx + r + 20) {
            dot(c, lx, H - 30, 3, C.live); txt(c, "replica", lx + 8, H - 27, { s: 8.5, c: C.tertiary });
            dot(c, lx, H - 16, 3, C.warn); txt(c, "hint", lx + 8, H - 13, { s: 8.5, c: C.tertiary });
          }
        },
        poke: function (x, y) {
          var best = -1, bd = 26;
          nodes.forEach(function (n, j) { var p = pos(n.ang, r), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = j; } });
          if (best < 0) return;
          if (nodes[best].down > 0) recover(best);
          else if (downCount() < 2) { fail(nodes[best], 6); auto = 9; }
        }
      };
    }
  };

  /* ---------- 3. Hindi vs Nepali LM: generation with attention arcs ---------- */
  S["slm"] = {
    label: "Animation: a small language model writes Hindi and Nepali sentences token by token, with arcs showing where each new token attends; finetuning shrinks the pull of the first token.",
    hint: "click to switch model",
    make: function (api) {
      var SETS = [
        { lang: "Hindi", toks: ["मैं", "कल", "बाज़ार", "जा", "ऊँगा", "और", "फल", "ला", "ऊँगा"], m: "base", sink: 0.376 },
        { lang: "Hindi", toks: ["मैं", "कल", "बाज़ार", "जा", "ऊँगा", "और", "फल", "ला", "ऊँगा"], m: "finetuned", sink: 0.126 },
        { lang: "Nepali", toks: ["म", "भोलि", "बजार", "गए", "र", "फलफूल", "किन्", "छु"], m: "base", sink: 0.376 },
        { lang: "Nepali", toks: ["म", "भोलि", "बजार", "गए", "र", "फलफूल", "किन्", "छु"], m: "finetuned", sink: 0.126 }
      ];
      var W, H, si = 0, k = 1, tm = 0, grow = 0, xs = [], fs = 15, base;
      function layout() {
        var set = SETS[si], fam = C.display + ", 'Noto Sans Devanagari', sans-serif", ws, total;
        fs = 16;
        do {
          ws = set.toks.map(function (t) { return measure(t, fs, 500, fam); });
          total = ws.reduce(function (a, b) { return a + b; }, 0) + (ws.length - 1) * fs * 0.9;
          if (total > W - 40) fs -= 1; else break;
        } while (fs > 10);
        var x = (W - total) / 2; xs = [];
        ws.forEach(function (w) { xs.push({ x: x + w / 2, w: w }); x += w + fs * 0.9; });
        base = H * 0.8;
      }
      function cap() {
        var s = SETS[si];
        api.cap(s.lang + " · " + s.m + " · first-token attention " + (s.sink * 100).toFixed(1) + "%");
      }
      function weights(j) {
        var s = SETS[si], w = [], sum = 0;
        for (var i = 1; i < j; i++) { var v = Math.exp(-(j - i) / 2.2) * (0.4 + hash(j + si * 3, i)); w[i] = v; sum += v; }
        w[0] = s.sink;
        for (i = 1; i < j; i++) w[i] = w[i] / sum * (1 - s.sink);
        return w;
      }
      function next() { si = (si + 1) % SETS.length; k = 1; tm = 0; grow = 0; layout(); cap(); }
      return {
        size: function (w, h) { W = w; H = h; layout(); cap(); },
        step: function (dt) {
          tm += dt; grow = Math.min(1, grow + dt * 2.5);
          var n = SETS[si].toks.length;
          if (k < n) { if (tm > 0.7) { k++; tm = 0; grow = 0; } }
          else if (tm > 2.4) next();
        },
        draw: function (c) {
          var s = SETS[si], fam = C.display + ", 'Noto Sans Devanagari', sans-serif", j = k - 1;
          var w = weights(j), top = base - fs - 2;
          for (var i = 0; i < j; i++) {
            var x0 = xs[j].x, x1 = xs[i].x, hgt = Math.min(Math.abs(x0 - x1) * 0.55, base - fs - 34);
            c.globalAlpha = clamp(0.15 + w[i] * 2.2, 0.15, 0.95) * grow;
            c.strokeStyle = i === 0 ? C.warn : C.accent; c.lineWidth = 0.6 + w[i] * 9;
            c.beginPath(); c.moveTo(x0, top); c.quadraticCurveTo((x0 + x1) / 2, top - hgt, x1, top); c.stroke();
          }
          c.globalAlpha = 1; c.lineWidth = 1;
          for (i = 0; i < k; i++) {
            txt(c, s.toks[i], xs[i].x, base, { s: fs, a: "center", f: fam, c: i === j ? C.ink : i === 0 ? C.warn : C.subtle, w: i === j ? 600 : 500 });
          }
          if (j > 0) txt(c, Math.round(w[0] * 100) + "%", xs[0].x, base + 14, { s: 9, a: "center", c: C.warn });
          if (Math.floor(tm * 2.5) % 2 === 0 && k < s.toks.length) {
            c.fillStyle = C.accent; c.fillRect(xs[j].x + xs[j].w / 2 + 4, base - fs * 0.8, 1.5, fs * 0.95);
          }
        },
        poke: next
      };
    }
  };

  /* ---------- 4. P2P: pieces stream in from several peers ---------- */
  S["p2p"] = {
    label: "Animation: a file downloads piece by piece from several peers at once; a piece that fails its SHA-256 check is fetched again.",
    hint: "click a peer to drop it",
    make: function (api) {
      var W, H, N = 32, peers = [], cells = [], queue = [], packets = [], doneT = 0, sync = 0, bad = 0;
      for (var i = 0; i < 4; i++) peers.push({ name: "peer " + "ABCD"[i], down: 0, inflight: 0, speed: rnd(0.7, 1.2) });
      function reset() {
        cells = []; queue = []; packets = []; doneT = 0; bad = 0;
        for (var j = 0; j < N; j++) { cells.push({ st: 0, by: -1, flash: 0 }); queue.push(j); }
        peers.forEach(function (p) { p.inflight = 0; });
      }
      reset();
      function pcol(i) { return [C.accent, C.live, C.warn, C.muted][i]; }
      function cellRect(j) {
        var x0 = W * 0.07, cw = (W * 0.86) / N;
        return { x: x0 + j * cw, y: H * 0.78, w: cw - 2, h: 12 };
      }
      function peerPos(i) { return { x: W * (0.22 + i * 0.187), y: H * 0.4 }; }
      function done() { return cells.filter(function (c) { return c.st === 2; }).length; }
      function cap() {
        var alive = peers.filter(function (p) { return !p.down; }).length;
        api.cap(doneT ? "SHA-256 ✓ · all " + N + " pieces verified" : "pieces " + done() + "/" + N + " · " + alive + " peers in parallel" + (bad ? " · " + bad + " re-fetched" : ""));
      }
      function drop(i, secs) {
        var p = peers[i];
        p.down = secs; p.inflight = 0;
        packets = packets.filter(function (k) { if (k.peer === i) { cells[k.piece].st = 0; queue.unshift(k.piece); return false; } return true; });
        cap();
      }
      return {
        size: function (w, h) { W = w; H = h; cap(); },
        step: function (dt) {
          sync += dt;
          if (doneT) { doneT += dt; if (doneT > 1.8) { reset(); cap(); } return; }
          peers.forEach(function (p, i) {
            if (p.down > 0) { p.down -= dt; if (p.down <= 0) { p.down = 0; cap(); } return; }
            while (p.inflight < 2 && queue.length) {
              var piece = queue.shift();
              cells[piece].st = 1; p.inflight++;
              packets.push({ peer: i, piece: piece, u: 0, dur: rnd(0.7, 1.1) / p.speed, bad: Math.random() < 0.06 });
            }
          });
          packets.forEach(function (k) {
            k.u += dt / k.dur;
            if (k.u >= 1) {
              peers[k.peer].inflight--;
              var cl = cells[k.piece];
              if (k.bad) { cl.st = 0; cl.flash = 1; queue.unshift(k.piece); bad++; }
              else { cl.st = 2; cl.by = k.peer; cl.flash = 0.6; }
              cap();
            }
          });
          packets = packets.filter(function (k) { return k.u < 1; });
          cells.forEach(function (cl) { cl.flash = Math.max(0, cl.flash - dt * 2); });
          if (done() === N) { doneT = 0.001; cap(); }
        },
        draw: function (c) {
          // tracker sync line
          var ty = H * 0.4, t0 = W * 0.07, t1 = W * 0.93;
          c.strokeStyle = C.hair; c.setLineDash([2, 5]);
          c.beginPath(); c.moveTo(t0, ty); c.lineTo(t1, ty); c.stroke(); c.setLineDash([]);
          var su = (sync * 0.45) % 1;
          dot(c, lerp(t0, t1, su), ty, 2, C.tertiary, 0.8);
          [t0, t1].forEach(function (x) {
            c.save(); c.translate(x, ty); c.rotate(Math.PI / 4); c.fillStyle = C.s3; c.strokeStyle = C.tertiary;
            c.fillRect(-5, -5, 10, 10); c.strokeRect(-5, -5, 10, 10); c.restore();
          });
          if (W > 430) txt(c, "trackers · SYNC", t0 - 6, ty + 20, { s: 8.5, c: C.tertiary });
          // packets
          packets.forEach(function (k) {
            var p = peerPos(k.peer), r = cellRect(k.piece), tx = r.x + r.w / 2, tyy = r.y;
            var u = ease(k.u), mx = (p.x + tx) / 2, my = (p.y + tyy) / 2 + 14;
            var x = (1 - u) * (1 - u) * p.x + 2 * (1 - u) * u * mx + u * u * tx;
            var y = (1 - u) * (1 - u) * (p.y + 12) + 2 * (1 - u) * u * my + u * u * tyy;
            c.globalAlpha = 0.18; c.strokeStyle = pcol(k.peer);
            c.beginPath(); c.moveTo(p.x, p.y + 12); c.quadraticCurveTo(mx, my, tx, tyy); c.stroke(); c.globalAlpha = 1;
            c.fillStyle = k.bad && k.u > 0.7 ? C.bad : pcol(k.peer);
            c.fillRect(x - 3, y - 3, 6, 6);
          });
          // peers
          peers.forEach(function (p, i) {
            var q = peerPos(i), dn = p.down > 0;
            rr(c, q.x - 24, q.y - 11, 48, 22, 11); c.fillStyle = C.s2; c.fill();
            c.strokeStyle = dn ? C.bad : pcol(i); c.globalAlpha = dn ? 0.7 : 1; if (dn) c.setLineDash([2, 3]); c.stroke(); c.setLineDash([]);
            txt(c, dn ? "offline" : p.name, q.x, q.y + 3.5, { s: 9, a: "center", c: dn ? C.bad : C.ink });
            c.globalAlpha = 1;
          });
          // file bar
          cells.forEach(function (cl, j) {
            var r = cellRect(j);
            c.fillStyle = cl.st === 2 ? pcol(cl.by) : C.s3;
            c.globalAlpha = cl.st === 2 ? 0.85 : 1;
            c.fillRect(r.x, r.y, r.w, r.h);
            if (cl.flash > 0) { c.globalAlpha = cl.flash; c.fillStyle = cl.st === 2 ? C.ink : C.bad; c.fillRect(r.x, r.y, r.w, r.h); }
            c.globalAlpha = 1;
          });
          if (doneT) {
            var rr0 = cellRect(0), rr1 = cellRect(N - 1);
            c.strokeStyle = C.live; c.lineWidth = 1.5; c.globalAlpha = Math.min(1, doneT * 3);
            c.strokeRect(rr0.x - 3, rr0.y - 3, rr1.x + rr1.w - rr0.x + 6, rr0.h + 6); c.globalAlpha = 1; c.lineWidth = 1;
          }
          txt(c, "3.6 GB · 512 KB pieces", W * 0.07, H * 0.78 + 26, { s: 8.5, c: C.tertiary });
        },
        poke: function (x, y) {
          if (doneT) return;
          peers.forEach(function (p, i) {
            var q = peerPos(i);
            if (Math.abs(q.x - x) < 30 && Math.abs(q.y - y) < 18) {
              if (p.down > 0) { p.down = 0; cap(); }
              else if (peers.filter(function (z) { return z.down > 0; }).length < 3) drop(i, 5);
            }
          });
        }
      };
    }
  };

  /* ---------- 5. Legal RAG: retrieve, then re-rank ---------- */
  S["legal-rag"] = {
    label: "Animation: a question about the GDPR pulls candidate chunks from 88 pages; a cross-encoder re-ranks them so the right article rises to the top and is cited.",
    hint: "click for another question",
    make: function (api) {
      var Q = [
        { q: "Can they keep my data after I delete my account?", art: "Art. 17" },
        { q: "How big can the fines get?", art: "Art. 83" },
        { q: "Can I stop them using my data for ads?", art: "Art. 21" },
        { q: "They have my address wrong. Can I fix it?", art: "Art. 16" }
      ];
      var OTHERS = ["Art. 5", "Art. 6", "Art. 13", "Art. 30", "Art. 9", "Art. 15", "Art. 4", "Art. 32", "Art. 7", "Art. 12"];
      var W, H, pages = [], qi = -1, t = 0, items = [], cols, rows, PW = 13, PH = 18;
      function layout() {
        var aw = W * 0.5 - 16, ah = H - 50;
        cols = Math.max(6, Math.floor(aw / (PW + 6))); rows = Math.max(2, Math.floor(ah / (PH + 7)));
        pages = [];
        for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) pages.push({ x: 16 + c * (PW + 6), y: 38 + r * (PH + 7), lit: 0 });
      }
      function nextQ() {
        qi = (qi + 1) % Q.length; t = 0;
        var picks = [], used = {};
        while (picks.length < 5) { var p = Math.floor(Math.random() * pages.length); if (!used[p]) { used[p] = 1; picks.push(p); } }
        var others = OTHERS.slice().sort(function () { return Math.random() - 0.5; });
        var trueDense = 2 + Math.floor(Math.random() * 3);
        var finals = [1, 2, 3, 4]; finals.sort(function () { return Math.random() - 0.5; });
        items = picks.map(function (p, i) {
          var isT = i === trueDense;
          return { page: p, art: isT ? Q[qi].art : others[i], t: isT, dense: i, fin: isT ? 0 : finals.pop() };
        });
        pages.forEach(function (p) { p.lit = 0; });
        api.cap("“" + Q[qi].q + "”");
      }
      function slot(rank) {
        var x = W * 0.6, w = W * 0.4 - 16, top = 36, h = (H - top - 22) / 5;
        return { x: x, y: top + rank * h, w: w, h: h - 4 };
      }
      return {
        size: function (w, h) { W = w; H = h; layout(); if (qi < 0) nextQ(); else items.forEach(function (it) { it.page = Math.min(it.page, pages.length - 1); }); },
        step: function (dt) { t += dt; if (t > 7.2) nextQ(); },
        draw: function (c) {
          var sweep = clamp(t / 1.3, 0, 1), sx = 16 + sweep * (cols * (PW + 6));
          // pages
          pages.forEach(function (p, i) {
            var cand = items.some(function (it) { return it.page === i; });
            var on = cand && p.x < sx;
            rr(c, p.x, p.y, PW, PH, 2); c.fillStyle = C.s3; c.fill();
            c.strokeStyle = on ? C.accent : C.hair; c.stroke();
            c.fillStyle = on ? C.accent : C.hairS;
            for (var l = 0; l < 3; l++) c.fillRect(p.x + 3, p.y + 4 + l * 4, PW - 6 - (l === 2 ? 3 : 0), 1.2);
          });
          if (t < 1.4) {
            c.globalAlpha = 0.5; c.strokeStyle = C.accent; c.lineWidth = 1.5;
            c.beginPath(); c.moveTo(sx, 34); c.lineTo(sx, 38 + rows * (PH + 7) - 4); c.stroke(); c.globalAlpha = 1; c.lineWidth = 1;
          }
          txt(c, "88 pages · 559 chunks", 16, H - 8, { s: 8.5, c: C.tertiary });
          var phase = t < 2.4 ? "dense retrieval" : "cross-encoder re-rank";
          if (t > 1.3) txt(c, "top-5 · " + phase, W - 16, H - 8 + 0, { s: 8.5, a: "right", c: t > 2.4 ? C.accent : C.tertiary });
          // items fly to the list, then re-rank
          if (t > 1.3) items.forEach(function (it) {
            var p = pages[it.page], fly = ease((t - 1.3 - it.dense * 0.08) / 0.8);
            var re = ease((t - 2.6) / 0.9), a = slot(it.dense), b = slot(it.fin);
            var x = lerp(a.x, b.x, re), y = lerp(a.y, b.y, re);
            x = lerp(p.x, x, fly); y = lerp(p.y, y, fly);
            var w = lerp(PW, a.w, fly), h = lerp(PH, a.h, fly);
            var win = it.t && t > 3.6;
            rr(c, x, y, w, h, 4); c.fillStyle = C.s2; c.fill();
            c.strokeStyle = win ? C.live : C.hairS; c.lineWidth = win ? 1.5 : 1; c.stroke(); c.lineWidth = 1;
            if (fly > 0.6) {
              c.globalAlpha = (fly - 0.6) / 0.4;
              txt(c, it.art, x + 8, y + h / 2 + 3.5, { s: 9.5, c: win ? C.ink : C.subtle, w: win ? 700 : 500 });
              var score = t > 2.6 ? (it.t ? 0.92 : 0.25 + 0.12 * (4 - it.fin)) : 0.75 - it.dense * 0.09;
              var bx = x + 56, bw = Math.max(10, w - 64 - (win ? 52 : 0));
              c.fillStyle = C.s3; c.fillRect(bx, y + h / 2 - 2, bw, 4);
              c.fillStyle = win ? C.live : C.accent; c.fillRect(bx, y + h / 2 - 2, bw * score, 4);
              if (win) txt(c, "✓ cited", x + w - 8, y + h / 2 + 3.5, { s: 9, a: "right", c: C.live, w: 600 });
              c.globalAlpha = 1;
            }
          });
        },
        poke: nextQ
      };
    }
  };

  /* ---------- 6. Narrative shift: embedding clusters drift over time ---------- */
  S["narrative"] = {
    label: "Animation: news sentences cluster by framing; as time windows advance the clusters shift, and the sentences that drive a shift light up.",
    hint: "click for the next time window",
    make: function (api) {
      var FR = ["economy", "security", "humanitarian"];
      var MIX = [[0.6, 0.25, 0.15], [0.55, 0.28, 0.17], [0.3, 0.55, 0.15], [0.25, 0.6, 0.15], [0.2, 0.35, 0.45], [0.18, 0.3, 0.52], [0.45, 0.3, 0.25], [0.6, 0.25, 0.15]];
      var W, H, pts = [], w = 0, tm = 0, shifts = {}, ring = 0, ringF = -1, rad = 30, N = 64;
      for (var i = 0; i < N; i++) pts.push({ f: i < N * 0.6 ? 0 : i < N * 0.85 ? 1 : 2, ox: 0, oy: 0, x: 0, y: 0, glow: 0, seed: Math.random() * TAU });
      function fcol(f) { return [C.accent, C.warn, C.live][f]; }
      function center(f) { return { x: W * [0.2, 0.5, 0.8][f], y: H * 0.5 + [4, -6, 6][f] }; }
      function offsets() {
        pts.forEach(function (p) { var a = rnd(0, TAU), d = Math.sqrt(Math.random()) * rad; p.ox = Math.cos(a) * d; p.oy = Math.sin(a) * d * 0.7; });
      }
      function advance() {
        var prev = MIX[w]; w = (w + 1) % MIX.length; tm = 0;
        var mix = MIX[w], want = mix.map(function (m) { return Math.round(m * N); });
        var have = [0, 0, 0]; pts.forEach(function (p) { have[p.f]++; });
        for (var f = 0; f < 3; f++) {
          while (have[f] > want[f]) {
            var to = [0, 1, 2].filter(function (g) { return have[g] < want[g]; })[0];
            if (to == null) break;
            var cand = pts.filter(function (p) { return p.f === f; });
            var p = pick(cand); p.f = to; p.glow = 1; have[f]--; have[to]++;
          }
        }
        var l1 = mix.reduce(function (s, m, k) { return s + Math.abs(m - prev[k]); }, 0);
        var lead = mix.indexOf(Math.max.apply(null, mix)), up = [0, 1, 2].sort(function (a, b) { return (mix[b] - prev[b]) - (mix[a] - prev[a]); })[0];
        if (l1 > 0.35) { shifts[w] = 1; ring = 1; ringF = up; api.cap("window " + (w + 1) + " · shift detected: " + FR[up] + " framing ↑"); }
        else { delete shifts[w]; api.cap("window " + (w + 1) + " · mostly " + FR[lead] + " framing"); }
      }
      return {
        size: function (ww, h) {
          W = ww; H = h; rad = Math.min(W * 0.1, H * 0.2); offsets();
          pts.forEach(function (p) { var c0 = center(p.f); p.x = c0.x + p.ox; p.y = c0.y + p.oy; });
          if (!tm) api.cap("window 1 · mostly economy framing");
        },
        step: function (dt) {
          tm += dt; if (tm > 2.6) advance();
          ring = Math.max(0, ring - dt * 0.6);
          pts.forEach(function (p) {
            var c0 = center(p.f), s = Math.sin(tm * 1.3 + p.seed) * 1.4;
            p.x += (c0.x + p.ox + s - p.x) * Math.min(1, dt * 2.4);
            p.y += (c0.y + p.oy + Math.cos(tm + p.seed) - p.y) * Math.min(1, dt * 2.4);
            p.glow = Math.max(0, p.glow - dt * 0.45);
          });
        },
        draw: function (c) {
          for (var f = 0; f < 3; f++) {
            var c0 = center(f);
            c.globalAlpha = 0.07; c.fillStyle = fcol(f);
            c.beginPath(); c.ellipse(c0.x, c0.y, rad + 10, (rad + 10) * 0.75, 0, 0, TAU); c.fill(); c.globalAlpha = 1;
            txt(c, FR[f], c0.x, c0.y + rad * 0.75 + 20, { s: 9, a: "center", c: C.tertiary });
          }
          if (ring > 0 && ringF >= 0) {
            var cr = center(ringF);
            c.globalAlpha = ring; c.strokeStyle = fcol(ringF); c.lineWidth = 1.5;
            c.beginPath(); c.ellipse(cr.x, cr.y, rad + 14 + (1 - ring) * 8, (rad + 14 + (1 - ring) * 8) * 0.75, 0, 0, TAU); c.stroke();
            c.globalAlpha = 1; c.lineWidth = 1;
          }
          pts.forEach(function (p) {
            if (p.glow > 0) dot(c, p.x, p.y, 6, fcol(p.f), p.glow * 0.35);
            dot(c, p.x, p.y, p.glow > 0.2 ? 2.6 : 2, fcol(p.f), 0.9);
          });
          // timeline
          var y = H - 12, x0 = W * 0.12, x1 = W * 0.88;
          c.strokeStyle = C.hairS; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
          for (var i = 0; i < MIX.length; i++) {
            var x = lerp(x0, x1, i / (MIX.length - 1));
            dot(c, x, y, i === w ? 4 : 2.2, i === w ? C.ink : C.tertiary);
            if (shifts[i]) { c.fillStyle = C.warn; c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x - 4, y - 12); c.lineTo(x + 4, y - 12); c.closePath(); c.fill(); }
          }
          txt(c, "time →", x1 + 8, y + 3, { s: 8.5, c: C.tertiary });
        },
        poke: advance
      };
    }
  };

  /* ---------- 7. POSIX shell: a pipeline of processes with job control ---------- */
  S["shell"] = {
    label: "Animation: a five-stage shell pipeline; lines of text flow through cat, grep, sort, uniq and wc, and Ctrl-Z stops the whole job until fg resumes it.",
    hint: "click for Ctrl-Z / fg",
    make: function (api) {
      var ST = ["cat", "grep", "sort", "uniq", "wc"], CMD = "$ cat access.log | grep 404 | sort | uniq -c | wc -l";
      var W, H, glyphs = [], emit = 0, buf = [], rel = 0, lastU = -1, count = 0, stopped = false, auto = 8, flash = [0, 0, 0, 0, 0], sig = 0, sigTxt = "";
      function box(i) {
        var gap = Math.max(14, W * 0.04), bw = Math.min(76, (W - 32 - gap * 4) / 5), total = bw * 5 + gap * 4, x0 = (W - total) / 2;
        return { x: x0 + i * (bw + gap), y: H * 0.58 - 13, w: bw, h: 26, gap: gap };
      }
      function cap() { api.cap(stopped ? "job [1] · stopped (SIGTSTP) · type fg" : "job [1] · running · 5 processes, 4 pipes · wc = " + count); }
      function toggle() {
        stopped = !stopped; sig = 1.2; sigTxt = stopped ? "^Z  [1]+ Stopped" : "fg  [1] running"; cap();
      }
      function seg(g, from) { var a = box(from), b = box(from + 1); g.x = a.x + a.w; g.tx = b.x; g.s = from; return g; }
      return {
        size: function (w, h) { W = w; H = h; cap(); },
        step: function (dt) {
          sig = Math.max(0, sig - dt);
          auto -= dt;
          if (auto <= 0) { toggle(); auto = stopped ? 2.2 : rnd(7, 10); }
          if (stopped) return;
          flash = flash.map(function (f) { return Math.max(0, f - dt * 3); });
          emit -= dt;
          if (emit <= 0) { emit = 0.16; flash[0] = 1; glyphs.push(seg({ v: Math.floor(Math.random() * 6), a: 1, y: 0, dead: 0 }, 0)); }
          var sp = clamp(W / 7, 50, 110);
          glyphs.forEach(function (g) {
            if (g.dead) { g.dead += dt; g.y += dt * 30; g.a = Math.max(0, 1 - g.dead * 2); return; }
            g.x += sp * dt;
            if (g.x < g.tx) return;
            var at = g.s + 1; flash[at] = 1;
            if (at === 1) { if (g.v % 2) { g.dead = 0.001; g.x = g.tx; } else seg(g, 1); }
            else if (at === 2) { buf.push(g.v); g.gone = 1; }
            else if (at === 3) { if (g.v === lastU) { g.dead = 0.001; g.x = g.tx; } else { lastU = g.v; seg(g, 3); } }
            else { count++; g.gone = 1; cap(); }
          });
          glyphs = glyphs.filter(function (g) { return !g.gone && g.a > 0; });
          // sort buffers four lines then releases them in order
          rel -= dt;
          if (buf.length >= 4 && rel <= 0) { buf.sort(); flash[2] = 1; glyphs.push(seg({ v: buf.shift(), a: 1, y: 0, dead: 0 }, 2)); rel = 0.18; }
          if (count > 999) count = 0;
        },
        draw: function (c) {
          var fs = 11; while (fs > 8 && measure(CMD, fs) > W - 32) fs -= 0.5;
          txt(c, CMD, 16, 50, { s: fs, c: C.muted });
          for (var i = 0; i < 5; i++) {
            var b = box(i);
            if (i < 4) { c.strokeStyle = C.hairS; c.beginPath(); c.moveTo(b.x + b.w, b.y + b.h / 2); c.lineTo(b.x + b.w + b.gap, b.y + b.h / 2); c.stroke(); }
            rr(c, b.x, b.y, b.w, b.h, 6); c.fillStyle = C.s2; c.fill();
            c.strokeStyle = stopped ? C.warn : flash[i] > 0 ? C.accent : C.hairS; c.lineWidth = flash[i] > 0 && !stopped ? 1.4 : 1; c.stroke(); c.lineWidth = 1;
            txt(c, ST[i], b.x + b.w / 2, b.y + b.h / 2 + 3.5, { s: 10.5, a: "center", c: stopped ? C.tertiary : C.ink, w: 600 });
            txt(c, "pid " + (4121 + i), b.x + b.w / 2, b.y + b.h + 13, { s: 8, a: "center", c: C.tertiary });
          }
          glyphs.forEach(function (g) {
            var b = box(g.s);
            c.globalAlpha = g.a * (stopped ? 0.5 : 1);
            c.fillStyle = g.dead ? C.bad : C.accent;
            var h = 3 + g.v;
            c.fillRect(g.x - 3, b.y + b.h / 2 - h / 2 + g.y, 6, h);
          });
          c.globalAlpha = 1;
          var last = box(4);
          if (buf.length) txt(c, "buf " + buf.length, box(2).x + box(2).w / 2, box(2).y - 6, { s: 8, a: "center", c: C.tertiary });
          if (sig > 0) { c.globalAlpha = Math.min(1, sig * 2); txt(c, sigTxt, W - 16, H - 10, { s: 10, a: "right", c: stopped ? C.warn : C.live, w: 600 }); c.globalAlpha = 1; }
          else txt(c, "→ " + count, Math.min(last.x + last.w, W - 16), H - 10, { s: 10, a: "right", c: C.live, w: 600 });
        },
        poke: function () { toggle(); auto = stopped ? 99 : rnd(7, 10); }
      };
    }
  };

  /* ---------- 8. ISRO CI detection: infrared clouds over a dark map, storms flagged early ---------- */
  // rough coastlines (lon, lat) for the INSAT-3D view: Arabia, India, Bay of Bengal, South-East Asia
  var LAND = [
    // Africa horn
    [[25, 31], [32.5, 31], [32.5, 29.9], [33.6, 27.5], [35.5, 24], [37.2, 21], [38.5, 18], [39.7, 15.5], [41.5, 13.8], [43.1, 12.6], [44, 10.5],
      [45, 10.4], [47, 11.1], [49, 11.3], [51.2, 11.9], [51, 10.4], [50.8, 9.2], [49.5, 6.8], [48, 4.5], [46, 2], [43, -1], [41.5, -1.8], [40, -3.5],
      [39.2, -6], [39.6, -8], [40.4, -11], [40.6, -15], [36, -20], [25, -20]],
    // Asian mainland, from Suez round Arabia, India and Indochina to China
    [[32.6, 31], [34.9, 29.5], [35, 28], [37, 25], [39, 21.5], [41, 18], [42.8, 15], [43.3, 12.7], [45, 12.8], [48, 14], [51, 15.2], [52.2, 16],
      [55, 17.5], [56.5, 18.5], [57.8, 19], [58.5, 20.5], [59.8, 22.5], [58.8, 23.6], [56.4, 24.8], [56.3, 26.2], [55.5, 25.3], [54, 24.2],
      [51.6, 24.2], [51.5, 25.9], [50.2, 26.2], [49.5, 27], [48.5, 28.5], [48, 29.9], [49.5, 30], [50.5, 29.2], [51.4, 27.9], [53, 26.8], [55, 26.6],
      [56.5, 27.2], [57.3, 25.8], [59, 25.4], [61.6, 25.2], [64, 25.3], [66.5, 25.4], [67.2, 24.8], [68.2, 23.7], [68.5, 23.5], [70, 22.9],
      [69.1, 22.3], [70, 21], [71, 20.7], [72.2, 21.2], [72.6, 22.2], [72.8, 21.1], [72.9, 20], [72.8, 19], [73.3, 17], [73.7, 15.5], [74.6, 13],
      [75.2, 11.7], [76, 10], [76.6, 8.9], [77.5, 8.1], [78.2, 8.9], [79.2, 9.3], [79.8, 10.3], [79.85, 11.5], [80.2, 13], [80.1, 15], [81, 16.4],
      [82.3, 16.6], [83.4, 17.7], [85, 19.3], [86.5, 20.2], [87, 21.5], [88.2, 21.7], [89, 21.8], [90.5, 22.4], [91.8, 22.3], [92.3, 20.7],
      [93, 19.5], [94.2, 18], [94.4, 16], [95.2, 15.8], [97.5, 16.5], [97.8, 15], [98.4, 13], [98.6, 10], [98.3, 8], [99.5, 6.5], [100.3, 5],
      [101, 3], [102.5, 1.8], [103.5, 1.3], [104.2, 1.5], [103.4, 4], [103, 5.5], [101.5, 6.8], [100.4, 7.5], [100, 9], [99.2, 10.5], [99.5, 12.5],
      [100, 13.4], [100.9, 13.5], [101.5, 12.7], [102.5, 12], [103, 11], [104.5, 10.4], [105, 8.6], [106.5, 9.5], [107, 10.4], [108.9, 11.3],
      [109.3, 13], [108.8, 15.4], [107, 17], [106.5, 18.5], [105.7, 19], [106.5, 20.3], [107.5, 21.5], [108.5, 21.6], [110, 21.2], [111.5, 21.5],
      [113.5, 22.2], [116, 22.9], [117.5, 24], [119, 25.5], [120, 27], [121.5, 28.5], [122, 30], [122, 45], [25, 45]],
    // Sri Lanka
    [[79.8, 9.8], [80.2, 9.8], [81, 8.6], [81.9, 7.4], [81.7, 6.3], [80.6, 5.9], [80, 6.6], [79.8, 8], [79.9, 9]],
    // Hainan, Taiwan, Luzon, Mindanao
    [[108.6, 19.2], [110, 20], [111, 19.6], [110.5, 18.5], [109.5, 18.2]],
    [[120.5, 22], [121.9, 25], [121, 25.3], [120.1, 23]],
    [[120, 18.5], [122.2, 18.5], [122, 16], [124, 13.5], [122.5, 13.8], [121, 14], [120, 15], [119.8, 16.3]],
    [[122, 7], [124, 6], [126.5, 7], [126, 9.5], [124, 9], [122.5, 8]],
    // Sumatra, Java, Borneo
    [[95.3, 5.6], [97.5, 5.2], [100, 2], [104, -1], [106, -3], [105.8, -5.8], [104.5, -5.9], [102, -4], [100.3, -1], [98.7, 1.7], [96.5, 3.5]],
    [[105.5, -6.2], [108, -6.3], [111, -6.6], [114.5, -7.7], [113, -8.3], [110, -8.1], [106.4, -7.4]],
    [[109, 1.5], [110, -1], [110.5, -3], [114, -3.5], [116.5, -2.2], [117.7, 1], [119, 5], [117.2, 7], [115.4, 5], [113, 3.2], [111, 1.6]]
  ];
  S["isro"] = {
    dark: true,
    label: "Animation: infrared clouds drift over a dark map of India and the Indian Ocean; storm cells grow and each is flagged as convective initiation before it peaks.",
    hint: "click to seed a storm",
    make: function (api) {
      var W, H, cell = 5, storms = [], t = 0, spawn = 0.5, flagged = 0, map = null, sc = 1, lon0 = 80, lat0 = 18.5;
      function px(lon) { return W / 2 + (lon - lon0) * sc; }
      function py(lat) { return H / 2 - (lat - lat0) * sc; }
      function buildMap() {
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        map = document.createElement("canvas");
        map.width = Math.round(W * dpr); map.height = Math.round(H * dpr);
        var m = map.getContext("2d");
        m.setTransform(dpr, 0, 0, dpr, 0, 0);
        var og = m.createLinearGradient(0, 0, 0, H);
        og.addColorStop(0, "#04070d"); og.addColorStop(1, "#08111f");
        m.fillStyle = og; m.fillRect(0, 0, W, H);
        // graticule
        m.strokeStyle = "rgba(140,180,230,0.10)"; m.setLineDash([2, 4]); m.lineWidth = 1;
        m.font = "500 8px " + C.mono; m.fillStyle = "rgba(160,190,230,0.38)";
        for (var lon = 40; lon <= 130; lon += 10) {
          var x = px(lon); if (x < 0 || x > W) continue;
          var lab = x > 18 && x < W - 150;
          m.beginPath(); m.moveTo(x, 0); m.lineTo(x, H); m.stroke();
          m.textAlign = "center"; if (lab) m.fillText(lon + "°E", x, H - 4);
        }
        for (var lat = -10; lat <= 40; lat += 10) {
          var y = py(lat); if (y < 30 || y > H - 14) continue;
          m.beginPath(); m.moveTo(0, y); m.lineTo(W, y); m.stroke();
          m.textAlign = "left"; m.fillText((lat < 0 ? -lat + "°S" : lat + "°N"), 4, y - 3);
        }
        m.setLineDash([]);
        // land: fill, dot texture, coastline
        function landPath() {
          m.beginPath();
          LAND.forEach(function (poly) {
            poly.forEach(function (p, k) { k ? m.lineTo(px(p[0]), py(p[1])) : m.moveTo(px(p[0]), py(p[1])); });
            m.closePath();
          });
        }
        m.save(); landPath(); m.clip();
        var lg = m.createLinearGradient(0, 0, 0, H);
        lg.addColorStop(0, "#1a2739"); lg.addColorStop(1, "#131e2d");
        m.fillStyle = lg; m.fillRect(0, 0, W, H);
        m.fillStyle = "rgba(150,190,230,0.13)";
        for (var yy = 1.5; yy < H; yy += 3.5) for (var xx = 1.5; xx < W; xx += 3.5) m.fillRect(xx, yy, 1, 1);
        m.restore();
        landPath(); m.strokeStyle = "rgba(130,185,240,0.62)"; m.lineWidth = 0.9; m.stroke();
      }
      function add(x, y) {
        storms.push({ x: x == null ? rnd(W * 0.08, W * 0.92) : x, y: y == null ? rnd(52, H - 26) : y, age: 0, life: rnd(6.5, 9), rad: rnd(10, 18), det: 0, dx: rnd(2, 7) });
      }
      function amp(s) { var p = s.age / s.life; return p < 0.55 ? ease(p / 0.55) : Math.max(0, 1 - (p - 0.55) / 0.45); }
      // enhanced-IR colour scale: grey cloud, then cyan, yellow, orange, red for the coldest tops
      function irColor(I) {
        if (I < 0.42) return "rgba(205,218,235," + ((I - 0.05) * 1.25).toFixed(3) + ")";
        if (I < 0.56) return "rgba(90,200,255,0.8)";
        if (I < 0.7) return "rgba(255,222,90,0.88)";
        if (I < 0.84) return "rgba(255,140,60,0.92)";
        if (I < 0.95) return "rgba(240,70,70,0.95)";
        return "rgba(255,255,255,0.98)";
      }
      function cap() { api.cap("INSAT-3D infrared · " + flagged + (flagged === 1 ? " storm flagged before it peaks" : " storms flagged before they peak")); }
      return {
        size: function (w, h) {
          W = w; H = h; cell = W < 480 ? 4 : 5;
          sc = Math.min(Math.max(H / 26, W / 80), H / 13);
          buildMap(); cap();
        },
        step: function (dt) {
          t += dt; spawn -= dt;
          if (spawn <= 0 && storms.length < 4) { spawn = rnd(1.3, 2.4); add(); }
          storms.forEach(function (s) {
            s.age += dt; s.x += s.dx * dt;
            if (!s.det && s.age / s.life > 0.18) { s.det = 0.001; flagged++; cap(); }
            if (s.det) s.det += dt;
          });
          storms = storms.filter(function (s) { return s.age < s.life; });
        },
        draw: function (c) {
          if (map) c.drawImage(map, 0, 0, W, H);
          // SAC Ahmedabad, where the work was done
          var ax = px(72.6), ay = py(23.0);
          if (ax > 0 && ax < W && ay > 28 && ay < H) {
            dot(c, ax, ay, 2 + 4 * ((t * 0.8) % 1), "#f2b84b", 0.5 * (1 - (t * 0.8) % 1));
            dot(c, ax, ay, 2, "#f2b84b");
            txt(c, "SAC Ahmedabad", ax + 6, ay - 4, { s: 8, c: "rgba(242,184,75,0.85)" });
          }
          // cloud field: drifting low cloud plus growing storm cells
          var cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
          for (var j = 0; j < rows; j++) {
            for (var i = 0; i < cols; i++) {
              var x = i * cell + cell / 2, y = j * cell + cell / 2, wx = x - t * 5;
              var n = Math.sin(wx * 0.035 + t * 0.2) * Math.sin(y * 0.075 - t * 0.15) + 0.6 * Math.sin((wx * 0.6 + y) * 0.03 + t * 0.1 + 1.3);
              var I = Math.max(0, n - 0.45) * 0.4;
              for (var k = 0; k < storms.length; k++) {
                var s = storms[k], dx = x - s.x, dy = y - s.y, r = s.rad * (0.6 + 0.6 * amp(s));
                I += amp(s) * Math.exp(-(dx * dx + dy * dy) / (2 * r * r));
              }
              if (I < 0.06) continue;
              c.fillStyle = irColor(Math.min(I, 1));
              c.fillRect(i * cell, j * cell, cell - 0.5, cell - 0.5);
            }
          }
          // satellite scan line
          var sy = ((t / 5) % 1) * H;
          var g = c.createLinearGradient(0, sy - 18, 0, sy);
          g.addColorStop(0, "rgba(120,190,255,0)"); g.addColorStop(1, "rgba(120,190,255,0.16)");
          c.fillStyle = g; c.fillRect(0, sy - 18, W, 18);
          c.fillStyle = "rgba(120,190,255,0.22)"; c.fillRect(0, sy, W, 1);
          // detections
          storms.forEach(function (s) {
            if (!s.det) return;
            var r = s.rad + 9, a = Math.min(1, s.det * 3) * Math.min(1, (s.life - s.age) * 1.5);
            c.globalAlpha = a; c.strokeStyle = "#3ee27a"; c.lineWidth = 1.3; c.setLineDash([4, 3]);
            c.strokeRect(s.x - r, s.y - r, r * 2, r * 2); c.setLineDash([]); c.lineWidth = 1;
            var lbl = s.det < 2.2 ? "CI · early" : "CI ✓", lw = measure(lbl, 8.5, 600) + 8;
            c.fillStyle = "rgba(4,7,13,0.85)"; c.fillRect(s.x - r, s.y - r - 13, lw, 12);
            txt(c, lbl, s.x - r + 4, s.y - r - 4, { s: 8.5, c: "#3ee27a", w: 600 });
            c.globalAlpha = 1;
          });
          // legend: model + enhanced-IR colour scale
          var bw = 112, bx = W - 12 - bw, by = H - 44, sw = [0.3, 0.5, 0.63, 0.77, 0.9, 1];
          c.fillStyle = "rgba(4,7,13,0.78)"; rr(c, bx, by, bw, 36, 5); c.fill();
          txt(c, "LSTM · ~75% accuracy", bx + 8, by + 12, { s: 8.5, c: "rgba(220,232,245,0.85)", w: 600 });
          sw.forEach(function (v, k) { c.fillStyle = irColor(v); c.fillRect(bx + 8 + k * 16, by + 18, 16, 4); });
          txt(c, "warm", bx + 8, by + 31, { s: 7.5, c: "rgba(200,220,240,0.6)" });
          txt(c, "cold tops", bx + 8 + 96, by + 31, { s: 7.5, a: "right", c: "rgba(200,220,240,0.6)" });
        },
        poke: function (x, y) { if (storms.length < 7) add(x, y); }
      };
    }
  };

  /* ---------- 9. Looms: weaving fabric next to live machine metrics ---------- */
  S["looms"] = {
    label: "Animation: a loom weaves a patterned fabric while a live panel shows its speed, pick count and a motor-vibration alert from a sensor.",
    hint: "click to inject a motor fault",
    make: function (api) {
      var W, H, row = 0, prog = 0, dir = 1, picks = 12480, rpm = 184, hist = [], fault = 0, auto = 9, t = 0;
      for (var i = 0; i < 60; i++) hist.push(184 + rnd(-4, 4));
      function fx1() { return W * 0.6; }
      function pat(r, c) { var a = Math.abs((c % 18) - 9) + Math.abs((r % 18) - 9); return a < 5 ? 1 : a < 7 ? 2 : 0; }
      function cap() { api.cap(fault ? "loom 07 · ⚠ vibration spike on motor (ESP32)" : "loom 07 · live · shift B"); }
      return {
        size: function (w, h) { W = w; H = h; cap(); },
        step: function (dt) {
          t += dt;
          auto -= dt;
          if (auto <= 0 && !fault) { fault = 2.6; auto = rnd(10, 14); cap(); }
          if (fault) { fault = Math.max(0, fault - dt); if (!fault) cap(); }
          var target = fault ? 128 : 184;
          rpm += (target + rnd(-3, 3) - rpm) * Math.min(1, dt * 3);
          prog += dt * rpm / 60 * 1.6;
          if (prog >= 1) { prog = 0; row++; dir = -dir; picks++; }
          if (Math.random() < dt * 12) { hist.push(rpm + (fault ? rnd(-16, 16) : rnd(-2, 2))); if (hist.length > 60) hist.shift(); }
        },
        draw: function (c) {
          var x0 = 16, x1 = fx1(), y0 = 34, y1 = H - 12, sp = 5, rh = 4;
          var cols = Math.floor((x1 - x0) / sp), vis = Math.floor((y1 - y0) / rh);
          // warp threads
          c.strokeStyle = C.hair;
          for (var i = 0; i <= cols; i++) { c.beginPath(); c.moveTo(x0 + i * sp + 2, y0 - 6); c.lineTo(x0 + i * sp + 2, y1); c.stroke(); }
          // woven rows: newest at the top, fabric moves down
          for (var r = 0; r < Math.min(vis, row + 1); r++) {
            var R = row - r, y = y0 + r * rh, part = r === 0;
            for (i = 0; i < cols; i++) {
              var xx = x0 + i * sp;
              if (part) { var edge = dir > 0 ? prog * cols : (1 - prog) * cols; if (dir > 0 ? i > edge : i < edge) continue; }
              var p = pat(R, i);
              c.fillStyle = p === 1 ? C.accent : p === 2 ? C.warn : C.s3;
              c.globalAlpha = (i + R) % 2 ? 0.95 : 0.6;
              c.fillRect(xx, y, sp - 1, rh - 1);
            }
          }
          c.globalAlpha = 1;
          // shuttle
          var sx = x0 + (dir > 0 ? prog : 1 - prog) * (x1 - x0) + (fault ? rnd(-1.5, 1.5) : 0);
          c.fillStyle = fault ? C.bad : C.ink;
          c.beginPath(); c.moveTo(sx - 9, y0 + 1); c.quadraticCurveTo(sx, y0 - 5, sx + 9, y0 + 1); c.quadraticCurveTo(sx, y0 + 6, sx - 9, y0 + 1); c.fill();
          // metrics panel
          var px = x1 + 18, pw = W - px - 16;
          if (pw < 70) return;
          txt(c, "speed", px, 46, { s: 8.5, c: C.tertiary });
          txt(c, Math.round(rpm) + " rpm", px, 66, { s: 17, f: C.display, w: 600, c: fault ? C.bad : C.ink });
          var sy = 76, sh = H - sy - 30;
          c.strokeStyle = fault ? C.bad : C.live; c.lineWidth = 1.3; c.beginPath();
          hist.forEach(function (v, k) {
            var x = px + k / (hist.length - 1) * pw, y = sy + sh - clamp((v - 110) / 90, 0, 1) * sh;
            k ? c.lineTo(x, y) : c.moveTo(x, y);
          });
          c.stroke(); c.lineWidth = 1;
          txt(c, "picks " + picks.toLocaleString("en-US"), px, H - 12, { s: 8.5, c: C.subtle });
          if (fault && Math.floor(t * 4) % 2 === 0) txt(c, "⚠ motor", W - 16, 46, { s: 8.5, a: "right", c: C.bad, w: 600 });
        },
        poke: function () { if (!fault) { fault = 2.6; auto = rnd(10, 14); cap(); } }
      };
    }
  };

  /* ---------- 10. Track Alumni: batch constellations refreshed by a scheduled job ---------- */
  S["alumni"] = {
    label: "Animation: alumni are grouped by graduation batch; a scheduled job sweeps across them, refreshes profiles, and the per-batch role chart updates.",
    hint: "click to run the refresh now",
    make: function (api) {
      var B = ["2019", "2020", "2021", "2022", "2023", "2024"], W, H, nodes = [], sweep = -1, wait = 1.5, updated = 0, total = 0, bars = [];
      B.forEach(function (b, bi) {
        for (var i = 0; i < 8; i++) {
          var seniority = (5 - bi) / 5;
          var st = Math.random() < 0.2 + seniority * 0.5 ? (Math.random() < seniority * 0.5 ? 2 : 1) : Math.random() < 0.15 ? 3 : 0;
          nodes.push({ b: bi, st: st, jx: Math.random(), jy: Math.random(), f: 0 });
        }
        bars.push([0, 0, 0, 0]);
      });
      function scol(s) { return [C.tertiary, C.accent, C.live, C.warn][s]; }
      function colX(bi) { return lerp(W * 0.08, W * 0.56, bi / (B.length - 1)); }
      function npos(n) { return { x: colX(n.b) + (n.jx - 0.5) * Math.min(W * 0.48 / 5 * 0.6, 70), y: 40 + n.jy * (H - 72) }; }
      function mix(bi) {
        var m = [0, 0, 0, 0], k = 0;
        nodes.forEach(function (n) { if (n.b === bi) { m[n.st]++; k++; } });
        return m.map(function (v) { return v / k; });
      }
      function cap() { api.cap("scheduled refresh · " + total + (total === 1 ? " profile" : " profiles") + " updated" + (sweep >= 0 ? " · job running" : "")); }
      function run() { if (sweep < 0) { sweep = 0; updated = 0; cap(); } }
      return {
        size: function (w, h) { W = w; H = h; bars = B.map(function (b, i) { return mix(i); }); cap(); },
        step: function (dt) {
          nodes.forEach(function (n) { n.f = Math.max(0, n.f - dt * 1.5); });
          if (sweep >= 0) {
            var old = sweep; sweep += dt / 2.6;
            var xa = lerp(W * 0.04, W * 0.6, old), xb = lerp(W * 0.04, W * 0.6, sweep);
            nodes.forEach(function (n) {
              var p = npos(n);
              if (p.x > xa && p.x <= xb) {
                n.f = 1;
                if (Math.random() < 0.3) { n.st = n.st === 0 ? 1 : n.st === 1 ? (Math.random() < 0.6 ? 2 : 3) : n.st; updated++; total++; }
              }
            });
            if (sweep >= 1) {
              sweep = -1; wait = rnd(3, 4.5); cap();
              if (nodes.every(function (n) { return n.st >= 2; }) || total > 60) nodes.forEach(function (n) { if (Math.random() < 0.5) n.st = Math.random() < 0.5 ? 0 : 1; });
            } else if (Math.floor(old * 10) !== Math.floor(sweep * 10)) cap();
          } else { wait -= dt; if (wait <= 0) run(); }
          bars = bars.map(function (bm, i) { var m = mix(i); return bm.map(function (v, k) { return v + (m[k] - v) * Math.min(1, dt * 3); }); });
        },
        draw: function (c) {
          // edges within a batch
          c.strokeStyle = C.hair;
          B.forEach(function (b, bi) {
            var ns = nodes.filter(function (n) { return n.b === bi; }).map(npos).sort(function (p, q) { return p.y - q.y; });
            c.beginPath(); ns.forEach(function (p, k) { k ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); }); c.stroke();
            txt(c, b, colX(bi), H - 10, { s: 8.5, a: "center", c: C.tertiary });
          });
          if (sweep >= 0) {
            var sx = lerp(W * 0.04, W * 0.6, sweep);
            var g = c.createLinearGradient(sx - 40, 0, sx, 0);
            g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, C.accent);
            c.globalAlpha = 0.18; c.fillStyle = g; c.fillRect(sx - 40, 32, 40, H - 56);
            c.globalAlpha = 0.8; c.strokeStyle = C.accent; c.beginPath(); c.moveTo(sx, 32); c.lineTo(sx, H - 24); c.stroke(); c.globalAlpha = 1;
          }
          nodes.forEach(function (n) {
            var p = npos(n);
            if (n.f > 0) dot(c, p.x, p.y, 4 + n.f * 6, scol(n.st), n.f * 0.3);
            dot(c, p.x, p.y, 3, scol(n.st));
          });
          // stacked role mix per batch
          var cx0 = Math.max(W * 0.66, W - 16 - 300), cw = W - cx0 - 16, top = 40, bh = H - top - 26;
          if (cw < 60) return;
          var bw = cw / B.length - 4;
          bars.forEach(function (bm, i) {
            var y = top + bh, x = cx0 + i * (bw + 4);
            for (var k = 0; k < 4; k++) {
              var hh = bm[k] * bh;
              c.fillStyle = scol(k); c.globalAlpha = 0.55; c.fillRect(x, y - hh, bw, hh - 1); y -= hh;
            }
            c.globalAlpha = 1;
          });
          var lx = cx0, ly = H - 10;
          [["student", 0], ["engineer", 1], ["lead", 2], ["founder", 3]].forEach(function (l) {
            if (lx + 50 > W) return;
            dot(c, lx + 3, ly - 3, 3, scol(l[1])); txt(c, l[0], lx + 9, ly, { s: 8, c: C.tertiary });
            lx += measure(l[0], 8) + 18;
          });
        },
        poke: run
      };
    }
  };

  /* ---------- mount + shared loop ---------- */
  readColors();
  var items = [], raf = 0, last = 0;

  grid.querySelectorAll(".proj").forEach(function (card) {
    var id = card.id.replace(/^proj-/, ""), def = S[id];
    if (!def) return;
    var wrap = document.createElement("div");
    wrap.className = "proj__art" + (def.dark ? " proj__art--dark" : "");
    wrap.innerHTML = '<canvas role="img"></canvas><span class="proj__cap mono"></span><span class="proj__hint mono">' + K.esc(def.hint) + "</span>";
    card.insertBefore(wrap, card.firstChild);
    var canvas = wrap.firstChild, capEl = wrap.children[1];
    canvas.setAttribute("aria-label", def.label);
    var it = { canvas: canvas, on: false, W: 0, warmed: false };
    var api = { cap: function (s) { if (capEl.textContent !== s) capEl.textContent = s; } };
    it.scene = def.make(api);
    it.ctx = K.fitCanvas(canvas, function (w, h) {
      it.W = w; it.H = h;
      it.scene.size(w, h);
      if (!it.warmed) {
        it.warmed = true;
        for (var i = 0; i < (reduce ? 150 : 60); i++) it.scene.step(1 / 30);
      }
      paint(it);
    });
    canvas.addEventListener("click", function (e) {
      if (!it.scene.poke) return;
      var r = canvas.getBoundingClientRect();
      it.scene.poke(e.clientX - r.left, e.clientY - r.top);
      if (reduce) { for (var i = 0; i < 45; i++) it.scene.step(1 / 30); paint(it); }
    });
    items.push(it);
  });

  function paint(it) {
    if (!it.W) return;
    it.ctx.clearRect(0, 0, it.W, it.H);
    it.ctx.save(); it.scene.draw(it.ctx); it.ctx.restore();
    it.ctx.globalAlpha = 1; it.ctx.setLineDash([]);
  }
  function loop(now) {
    var dt = Math.min((now - last) / 1000, 0.05), any = false;
    last = now;
    items.forEach(function (it) {
      if (!it.on || !it.W) return;
      any = true;
      it.scene.step(dt);
      paint(it);
    });
    raf = any ? requestAnimationFrame(loop) : 0;
  }
  function kick() { if (!raf && !reduce && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); } }

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var it = items.filter(function (x) { return x.canvas === e.target; })[0];
        if (it) it.on = e.isIntersecting;
      });
      kick();
    }, { threshold: 0.15 });
    items.forEach(function (it) { io.observe(it.canvas); });
  } else { items.forEach(function (it) { it.on = true; }); kick(); }

  document.addEventListener("visibilitychange", function () { if (!document.hidden) kick(); });
  document.addEventListener("themechange", function () { readColors(); items.forEach(paint); });
})();
