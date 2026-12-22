/* Scene: Dynamo-style key-value store.
   A consistent-hash ring with 5 nodes. Each key goes to the next 3 nodes clockwise (N=3, W=2).
   Click a node to kill it: writes go to a stand-in that keeps a hint (sloppy quorum), and the
   hints are handed back when you revive it (hinted handoff). At most 2 nodes can be down. */
(function () {
  "use strict";
  var K = window.HeroKit;
  var TAU = Math.PI * 2;
  var KEYS = ["user:42", "cart:7f3", "sess:a19", "img:0c2", "doc:5b8", "feed:31", "post:9e", "inv:204", "geo:ind", "tok:77d"];

  window.HeroScenes.push({
    id: "dynamo",
    tab: "Dynamo KV",
    title: "dynamo-kv · consistent-hash ring · N=3 R=2 W=2",
    hint: "click a node to kill it",
    project: "dynamo",
    name: "Dynamo-style key-value store",
    metric: "0 of 31,146 writes lost across 15 injected faults",
    duration: 13000,
    create: function (stage, api) {
      stage.classList.add("sc--canvas");
      stage.innerHTML =
        '<canvas class="sc__canvas" role="img" aria-label="Consistent hashing ring with five nodes. Keys are written to three nodes; click a node to fail or revive it."></canvas>' +
        '<div class="sc__log mono"></div>';
      var canvas = stage.querySelector("canvas");
      var log = K.logger(stage.querySelector(".sc__log"), 3);
      var W = 0, H = 0, cx = 0, cy = 0, R = 0, colors = api.colors();
      var running = false, last = 0;
      var ctx = K.fitCanvas(canvas, function (w, h) {
        W = w; H = h; cx = W / 2; cy = H / 2; R = Math.min(W, H) * 0.35;
        if (!running) draw(0);
      });

      var nodes = [0.15, 1.38, 2.55, 3.8, 5.05].map(function (a, i) {
        var n = { id: "n" + (i + 1), angle: a, up: true, flash: 0, vnodes: [] };
        for (var k = 0; k < 4; k++) n.vnodes.push((a + (k + 1) * 1.17 + i * 0.37) % TAU);
        return n;
      });
      var packets = [], keys = [], hints = [];
      var nextKey = 500, nextAuto = 6000, autoNode = null, lastUser = -1e9;

      function pos(angle, r) {
        var a = angle - Math.PI / 2;
        return { x: cx + Math.cos(a) * (r || R), y: cy + Math.sin(a) * (r || R) };
      }
      function upCount() { return nodes.filter(function (n) { return n.up; }).length; }

      function spawnKey() {
        var angle = Math.random() * TAU;
        var name = KEYS[Math.floor(Math.random() * KEYS.length)];
        var sorted = nodes.slice().sort(function (a, b) {
          return ((a.angle - angle + TAU) % TAU) - ((b.angle - angle + TAU) % TAU);
        });
        var owners = sorted.slice(0, 3);
        var downOwners = owners.filter(function (o) { return !o.up; });
        var targets = sorted.filter(function (n) { return n.up; }).slice(0, 3).map(function (n) {
          var standIn = owners.indexOf(n) === -1;
          return { node: n, owner: standIn ? downOwners.shift() : null };
        });
        keys.push({ angle: angle, life: 1, name: name });
        targets.forEach(function (tg, i) {
          packets.push({
            from: pos(angle), to: tg.node, t: -i * 0.06, speed: 1.3 + Math.random() * 0.4,
            kind: tg.owner ? "warn" : "accent",
            arrive: function () {
              tg.node.flash = 1;
              if (tg.owner) hints.push({ holder: tg.node, owner: tg.owner });
            }
          });
        });
        var ids = targets.map(function (tg) { return tg.owner ? '<span class="warn">' + tg.node.id + "*</span>" : tg.node.id; });
        var hintNote = targets.filter(function (tg) { return tg.owner; }).map(function (tg) { return tg.owner.id; });
        log('<span class="acc">PUT</span> ' + name + " → [" + ids.join(", ") + '] <span class="ok">ack 2/3 ✓</span>' +
          (hintNote.length ? ' <span class="warn">hint for ' + hintNote.join(", ") + "</span>" : ""));
      }

      function fail(n) {
        n.up = false;
        log('<span class="err">✗ ' + n.id + " down</span> · gossip marks it DEAD · writes still succeed");
      }
      function revive(n) {
        n.up = true;
        var mine = hints.filter(function (h) { return h.owner === n; });
        hints = hints.filter(function (h) { return h.owner !== n; });
        var byHolder = {};
        mine.forEach(function (h) { byHolder[h.holder.id] = h.holder; });
        Object.keys(byHolder).forEach(function (id) {
          packets.push({ from: pos(byHolder[id].angle), to: n, t: 0, speed: 0.9, kind: "live", arrive: function () { n.flash = 1; } });
        });
        log('<span class="ok">✓ ' + n.id + " back</span> · hinted handoff delivered " + mine.length + " key" + (mine.length === 1 ? "" : "s"));
      }

      function nodeAt(x, y) {
        for (var i = 0; i < nodes.length; i++) {
          var p = pos(nodes[i].angle);
          if (Math.hypot(p.x - x, p.y - y) < 24) return nodes[i];
        }
        return null;
      }
      canvas.addEventListener("click", function (e) {
        var r = canvas.getBoundingClientRect();
        var n = nodeAt(e.clientX - r.left, e.clientY - r.top);
        if (!n) return;
        api.hold();
        lastUser = performance.now();
        if (autoNode === n) autoNode = null;
        if (!n.up) revive(n);
        else if (upCount() <= 3) log('<span class="warn">max 2 nodes down</span> · keeps a 2-of-3 write quorum reachable');
        else fail(n);
        if (!running) draw(0);
      });
      canvas.addEventListener("pointermove", function (e) {
        var r = canvas.getBoundingClientRect();
        canvas.style.cursor = nodeAt(e.clientX - r.left, e.clientY - r.top) ? "pointer" : "default";
      });

      function curve(p, q, t) {
        var mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
        var c = { x: mx + (cx - mx) * 0.55, y: my + (cy - my) * 0.55 };
        var u = 1 - t;
        return { x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, y: u * u * p.y + 2 * u * t * c.y + t * t * q.y, c: c };
      }

      function draw(dt) {
        if (!W) return;
        ctx.clearRect(0, 0, W, H);
        ctx.lineWidth = 1;
        ctx.strokeStyle = colors.hairline;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
        ctx.setLineDash([2, 5]);
        ctx.beginPath(); ctx.arc(cx, cy, R * 0.62, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);

        nodes.forEach(function (n) {
          n.vnodes.forEach(function (a) {
            var p1 = pos(a, R - 4), p2 = pos(a, R + 4);
            ctx.strokeStyle = n.up ? colors.tertiary : colors.err;
            ctx.globalAlpha = n.up ? 0.6 : 0.35;
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          });
        });
        ctx.globalAlpha = 1;

        keys = keys.filter(function (k) { k.life -= dt * 0.45; return k.life > 0; });
        keys.forEach(function (k) {
          var p = pos(k.angle), lp = pos(k.angle, R + 34);
          ctx.globalAlpha = Math.max(k.life, 0);
          ctx.fillStyle = colors.accent; ctx.strokeStyle = colors.accent;
          ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(p.x, p.y, 3.2 + (1 - k.life) * 14, 0, TAU); ctx.stroke();
          ctx.font = "10px " + colors.mono; ctx.fillStyle = colors.subtle;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(k.name, lp.x, lp.y);
        });
        ctx.globalAlpha = 1;

        packets = packets.filter(function (pk) {
          pk.t += dt * pk.speed;
          if (pk.t < 0) return true;
          var to = pos(pk.to.angle), tt = Math.min(pk.t, 1), tr = curve(pk.from, to, tt), col = colors[pk.kind];
          ctx.strokeStyle = col; ctx.globalAlpha = 0.18;
          ctx.beginPath(); ctx.moveTo(pk.from.x, pk.from.y); ctx.quadraticCurveTo(tr.c.x, tr.c.y, to.x, to.y); ctx.stroke();
          ctx.globalAlpha = 1; ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(tr.x, tr.y, 2.6, 0, TAU); ctx.fill();
          if (pk.t >= 1) { pk.arrive(); return false; }
          return true;
        });

        nodes.forEach(function (n) {
          var p = pos(n.angle);
          n.flash = Math.max(0, n.flash - dt * 2.2);
          ctx.fillStyle = colors.surface;
          ctx.strokeStyle = n.up ? (n.flash > 0.05 ? colors.accent : colors.hairline) : colors.err;
          ctx.lineWidth = 1.5;
          if (!n.up) ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.arc(p.x, p.y, 16 + n.flash * 4, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.setLineDash([]); ctx.lineWidth = 1;
          ctx.font = "600 10.5px " + colors.mono; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = n.up ? colors.ink : colors.err;
          ctx.fillText(n.up ? n.id : "✗", p.x, p.y + 0.5);
          var h = hints.filter(function (x) { return x.holder === n; }).length;
          if (h) {
            ctx.fillStyle = colors.warn;
            ctx.beginPath(); ctx.arc(p.x + 13, p.y - 13, 7.5, 0, TAU); ctx.fill();
            ctx.fillStyle = "#1a1a1a"; ctx.font = "700 9px " + colors.mono;
            ctx.fillText(String(h), p.x + 13, p.y - 12.5);
          }
        });

        var up = upCount();
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = colors.tertiary; ctx.font = "10px " + colors.mono;
        ctx.fillText("coordinator", cx, cy - 8);
        ctx.fillStyle = up < 5 ? colors.warn : colors.subtle; ctx.font = "600 11px " + colors.mono;
        ctx.fillText(up + "/5 up" + (up < 5 ? " · writes OK" : ""), cx, cy + 9);
      }

      function frame(now) {
        if (!running) return;
        var dt = Math.min((now - last) / 1000, 0.05), ms = dt * 1000;
        last = now;
        nextKey -= ms;
        if (nextKey <= 0) { spawnKey(); nextKey = 950 + Math.random() * 650; }
        if (now - lastUser > 12000) {
          nextAuto -= ms;
          if (nextAuto <= 0) {
            if (autoNode) { revive(autoNode); autoNode = null; nextAuto = 7000; }
            else if (upCount() === 5) { autoNode = nodes[Math.floor(Math.random() * 5)]; fail(autoNode); nextAuto = 5500; }
            else nextAuto = 3000;
          }
        }
        draw(dt);
        requestAnimationFrame(frame);
      }

      return {
        start: function () {
          if (running) return;
          if (api.reduce) { draw(0); return; }
          running = true; last = performance.now();
          requestAnimationFrame(frame);
        },
        stop: function () { running = false; },
        theme: function () { colors = api.colors(); if (!running) draw(0); }
      };
    }
  });
})();
