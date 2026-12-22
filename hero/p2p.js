/* Scene: Peer-to-peer file sharing.
   A file is split into pieces that download in parallel from several peers (round-robin, 2 per peer).
   Each piece is SHA-256 checked; a bad piece is re-requested. Synced trackers sit at the top.
   Click a peer to drop it: its pieces are re-queued to the others. */
(function () {
  "use strict";
  var K = window.HeroKit;
  var TAU = Math.PI * 2;
  var PIECES = 32, PER_PEER = 2;

  window.HeroScenes.push({
    id: "p2p",
    tab: "P2P sharing",
    title: "p2p-share · parallel piece download · C++",
    hint: "click a peer to drop it",
    project: "p2p",
    name: "Peer-to-peer file sharing",
    metric: "3.6 GB in ~15 s · multi-tracker sync",
    duration: 12000,
    create: function (stage, api) {
      stage.classList.add("sc--canvas");
      stage.innerHTML =
        '<canvas class="sc__canvas" role="img" aria-label="A file downloads as pieces from four peers at once. Click a peer to drop it."></canvas>' +
        '<div class="sc__log mono"></div>';
      var canvas = stage.querySelector("canvas");
      var log = K.logger(stage.querySelector(".sc__log"), 3);
      var W = 0, H = 0, colors = api.colors(), running = false, last = 0;
      var ctx = K.fitCanvas(canvas, function (w, h) { W = w; H = h; if (!running) draw(0); });

      var peers = ["A", "B", "C", "D"].map(function (n) { return { name: n, up: true, active: 0, flash: 0 }; });
      var pieces, flash, flashCol, packets, rr, doneHold, syncT = 0, nextAuto = 5000, autoPeer = null, lastUser = -1e9;

      function reset() {
        pieces = []; flash = []; flashCol = [];
        for (var i = 0; i < PIECES; i++) { pieces.push(0); flash.push(0); flashCol.push("live"); }
        packets = []; rr = 0; doneHold = 0;
        peers.forEach(function (p) { p.active = 0; });
        log('<span class="acc">GET</span> ubuntu.iso · 3.6 GB → 512 KB pieces <span class="muted">(shown scaled)</span>');
      }
      reset();

      function peerPos(i) { return { x: W * (0.2 + i * 0.2), y: 74 }; }
      function grid() {
        var gw = Math.min(W - 48, 440), cols = 16, cw = gw / cols;
        return { x: (W - gw) / 2, y: H - 92, cw: cw, ch: Math.min(cw * 0.78, 18), cols: cols };
      }
      function cellPos(i) {
        var g = grid(), c = i % g.cols, r = Math.floor(i / g.cols);
        return { x: g.x + c * g.cw + g.cw / 2, y: g.y + r * (g.ch + 4) + g.ch / 2 };
      }

      function schedule() {
        var missing = [];
        pieces.forEach(function (s, i) { if (s === 0) missing.push(i); });
        while (missing.length) {
          var peer = null;
          for (var k = 0; k < peers.length; k++) {
            var p = peers[(rr + k) % peers.length];
            if (p.up && p.active < PER_PEER) { peer = p; rr = (rr + k + 1) % peers.length; break; }
          }
          if (!peer) break;
          var idx = missing.splice(Math.floor(Math.random() * Math.min(missing.length, 6)), 1)[0];
          pieces[idx] = 1; peer.active++;
          packets.push({ peer: peer, piece: idx, t: 0, speed: 0.6 + Math.random() * 0.45 });
        }
      }

      function arrive(pk) {
        pk.peer.active--;
        if (Math.random() < 0.06) {
          pieces[pk.piece] = 0; flash[pk.piece] = 1; flashCol[pk.piece] = "err";
          log('<span class="err">piece ' + pk.piece + "</span> · sha256 mismatch → re-request from another peer");
        } else {
          pieces[pk.piece] = 2; flash[pk.piece] = 1; flashCol[pk.piece] = "live";
        }
        if (pieces.every(function (s) { return s === 2; })) {
          log('<span class="ok">✓ all pieces verified (sha256)</span> · file assembled');
          doneHold = 2.2;
        }
      }

      function drop(peer) {
        peer.up = false;
        var lost = packets.filter(function (pk) { return pk.peer === peer; });
        lost.forEach(function (pk) { pieces[pk.piece] = 0; });
        packets = packets.filter(function (pk) { return pk.peer !== peer; });
        peer.active = 0;
        log('<span class="err">peer ' + peer.name + " left</span> · " + lost.length + " piece" + (lost.length === 1 ? "" : "s") + " re-queued round-robin");
      }
      function rejoin(peer) {
        peer.up = true; peer.flash = 1;
        log('<span class="ok">peer ' + peer.name + " joined</span> · trackers sync the new seeder");
      }

      canvas.addEventListener("click", function (e) {
        var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        peers.forEach(function (p, i) {
          var q = peerPos(i);
          if (Math.hypot(q.x - x, q.y - y) > 24) return;
          api.hold(); lastUser = performance.now();
          if (autoPeer === p) autoPeer = null;
          if (p.up) {
            if (peers.filter(function (z) { return z.up; }).length <= 1) { log('<span class="warn">keep at least one seeder</span>'); return; }
            drop(p);
          } else rejoin(p);
          if (!running) draw(0);
        });
      });
      canvas.addEventListener("pointermove", function (e) {
        var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        canvas.style.cursor = peers.some(function (p, i) { var q = peerPos(i); return Math.hypot(q.x - x, q.y - y) < 24; }) ? "pointer" : "default";
      });

      function draw(dt) {
        if (!W) return;
        ctx.clearRect(0, 0, W, H);
        ctx.textAlign = "center"; ctx.textBaseline = "middle";

        // trackers
        syncT = (syncT + dt * 0.55) % 1;
        var tx = [W / 2 - 70, W / 2, W / 2 + 70];
        ctx.strokeStyle = colors.hairline; ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.moveTo(tx[0], 20); ctx.lineTo(tx[2], 20); ctx.stroke(); ctx.setLineDash([]);
        var sx = tx[0] + (tx[2] - tx[0]) * syncT;
        ctx.fillStyle = colors.accent; ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.arc(sx, 20, 2.2, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
        tx.forEach(function (x, i) {
          ctx.fillStyle = colors.surface; ctx.strokeStyle = colors.hairline;
          roundRect(x - 17, 11, 34, 18, 5); ctx.fill(); ctx.stroke();
          ctx.fillStyle = colors.subtle; ctx.font = "600 9.5px " + colors.mono;
          ctx.fillText("T" + (i + 1), x, 20.5);
        });
        ctx.fillStyle = colors.tertiary; ctx.font = "9.5px " + colors.mono;
        ctx.fillText("trackers · SYNC broadcast", W / 2, 40);

        // links peer -> grid
        var g = grid(), target = { x: W / 2, y: g.y - 6 };
        peers.forEach(function (p, i) {
          var q = peerPos(i);
          ctx.strokeStyle = p.up ? colors.hairline : colors.err;
          ctx.globalAlpha = p.up ? 0.5 : 0.25;
          ctx.beginPath(); ctx.moveTo(q.x, q.y + 18); ctx.lineTo(target.x, target.y); ctx.stroke();
        });
        ctx.globalAlpha = 1;

        // packets
        packets = packets.filter(function (pk) {
          pk.t += dt * pk.speed;
          var a = peerPos(peers.indexOf(pk.peer)), b = cellPos(pk.piece), t = Math.min(pk.t, 1);
          var e = t * t * (3 - 2 * t);
          var x = a.x + (b.x - a.x) * e, y = a.y + 18 + (b.y - a.y - 18) * e;
          ctx.fillStyle = colors.accent;
          ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill();
          if (pk.t >= 1) { arrive(pk); return false; }
          return true;
        });

        // peers
        peers.forEach(function (p, i) {
          var q = peerPos(i);
          p.flash = Math.max(0, p.flash - dt * 2);
          ctx.fillStyle = colors.surface;
          ctx.strokeStyle = p.up ? (p.active ? colors.accent : colors.hairline) : colors.err;
          ctx.lineWidth = 1.5; if (!p.up) ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.arc(q.x, q.y, 17 + p.flash * 4, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.setLineDash([]); ctx.lineWidth = 1;
          ctx.fillStyle = p.up ? colors.ink : colors.err; ctx.font = "600 11px " + colors.mono;
          ctx.fillText(p.up ? p.name : "✗", q.x, q.y + 0.5);
          ctx.fillStyle = colors.tertiary; ctx.font = "9.5px " + colors.mono;
          ctx.fillText(p.up ? "seeder · " + p.active + "↑" : "offline", q.x, q.y + 30);
        });

        // downloader + pieces
        ctx.fillStyle = colors.subtle; ctx.font = "10px " + colors.mono;
        ctx.fillText("you · " + peers.filter(function (p) { return p.up; }).length + " peers · thread pool", W / 2, g.y - 16);
        for (var i = 0; i < PIECES; i++) {
          var c = cellPos(i), s = pieces[i];
          flash[i] = Math.max(0, flash[i] - dt * 2.5);
          ctx.fillStyle = s === 2 ? colors.accent : colors.surface;
          ctx.globalAlpha = s === 2 ? 0.85 : 1;
          ctx.strokeStyle = s === 1 ? colors.accent : colors.hairline;
          roundRect(c.x - g.cw / 2 + 1.5, c.y - g.ch / 2, g.cw - 3, g.ch, 3); ctx.fill(); ctx.stroke();
          if (flash[i] > 0) {
            ctx.globalAlpha = flash[i]; ctx.fillStyle = colors[flashCol[i]];
            roundRect(c.x - g.cw / 2 + 1.5, c.y - g.ch / 2, g.cw - 3, g.ch, 3); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
        var done = pieces.filter(function (s) { return s === 2; }).length;
        ctx.fillStyle = colors.ink; ctx.font = "600 11px " + colors.mono;
        ctx.fillText(Math.round((done / PIECES) * 100) + "% · " + done + "/" + PIECES + " pieces · each SHA-256 verified", W / 2, g.y + 2 * (g.ch + 4) + 14);
      }

      function roundRect(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      }

      function frame(now) {
        if (!running) return;
        var dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        if (doneHold > 0) { doneHold -= dt; if (doneHold <= 0) reset(); }
        else schedule();
        if (now - lastUser > 10000) {
          nextAuto -= dt * 1000;
          if (nextAuto <= 0) {
            if (autoPeer) { rejoin(autoPeer); autoPeer = null; nextAuto = 6000; }
            else { autoPeer = peers[1 + Math.floor(Math.random() * 3)]; if (autoPeer.up) drop(autoPeer); nextAuto = 3200; }
          }
        }
        draw(dt);
        requestAnimationFrame(frame);
      }

      return {
        start: function () {
          if (running) return;
          if (api.reduce) { schedule(); draw(0); return; }
          running = true; last = performance.now();
          requestAnimationFrame(frame);
        },
        stop: function () { running = false; },
        theme: function () { colors = api.colors(); if (!running) draw(0); }
      };
    }
  });
})();
