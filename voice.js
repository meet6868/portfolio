/* Hands-free voice agent ("Talk to me"): a Siri-style overlay that can be opened from anywhere on the page.
   Open it and it greets the visitor, then listens. It notices when the visitor stops talking, sends the
   recording to the Sarvam worker, speaks the reply with matching emotion and listens again, like a
   conversation. Tap the orb to interrupt or to talk again. Shares one conversation with the text chat.
   Needs chat.js (window.MeetAI) and a VOICE_API worker URL there. */
(function () {
  "use strict";
  var AI = window.MeetAI;
  var root = document.getElementById("va");
  if (!AI || !AI.voiceApi || !root) return;
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) || typeof window.MediaRecorder !== "function") return;
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  var canvas = document.getElementById("vaOrb"), stateEl = document.getElementById("vaState");
  var youEl = document.getElementById("vaYou"), sayEl = document.getElementById("vaSay");
  var orbBtn = document.getElementById("vaTap"), fab = document.querySelector(".va-fab"), hint = document.getElementById("vaHint");
  var MAX_SECS = 15, NO_SPEECH_SECS = 8, END_SILENCE_MS = 950;
  var GREETING = {
    en: { src: "assets/voice/greet-en.mp3", text: "Hey there! I'm Meet, well, an AI version of me. Ask me anything about my projects, my ISRO internship, or when I can join. Go ahead, I'm listening!" },
    hi: { src: "assets/voice/greet-hi.mp3", text: "नमस्ते! मैं मीत हूँ, यानी मेरा AI वर्ज़न। मेरे projects, ISRO internship या joining के बारे में कुछ भी पूछिए। बोलिए, मैं सुन रहा हूँ!" }
  };
  var PALETTES = {
    listening:  ["#4fd1ff", "#7b8cff", "#80ffdb", "#5e60ce"],
    thinking:   ["#9d4edd", "#7b8cff", "#4fd1ff", "#c77dff"],
    warm:       ["#7b8cff", "#4fd1ff", "#ff6fb5", "#ffd166"],
    cheerful:   ["#ffd166", "#ff8fab", "#7bdff2", "#b2f7ef"],
    excited:    ["#ff6b6b", "#ffb347", "#ff6fb5", "#ffe66d"],
    calm:       ["#4fd1ff", "#7b8cff", "#80ffdb", "#5e60ce"],
    thoughtful: ["#9d4edd", "#7b8cff", "#4fd1ff", "#c77dff"],
    apologetic: ["#a0aec0", "#7b8cff", "#90cdf4", "#b794f4"]
  };

  var state = "closed", emotion = "warm", ctx = null, stream = null, micAn = null, outAn = null;
  var audio = new Audio(), outSource = null, recorder = null, chunks = [], level = 0, raf = 0, t0 = 0;
  var vad = null, words = [], lastFocus = null;

  /* ---------- UI ---------- */
  function setState(s, label) {
    state = s;
    root.setAttribute("data-state", s);
    var text = label || {
      greeting: "Speaking · tap to interrupt", speaking: "Speaking · tap to interrupt", listening: "Listening…",
      thinking: "Thinking…", idle: "Tap the orb to talk"
    }[s] || "";
    stateEl.textContent = text;
    orbBtn.setAttribute("aria-label", s === "listening" ? "Stop listening and send" : s === "speaking" || s === "greeting" ? "Interrupt" : "Talk");
  }
  function caption(you, say) {
    if (you != null) { youEl.textContent = you; youEl.hidden = !you; }
    if (say != null) { words = String(say).split(/(\s+)/); sayEl.textContent = say; }
  }
  // reveal the reply word by word in step with the voice
  function revealWords() {
    if (audio.paused || !words.length || !audio.duration || !isFinite(audio.duration)) return;
    var n = Math.ceil(words.length * Math.min(1, audio.currentTime / Math.max(0.5, audio.duration - 0.3)));
    sayEl.innerHTML = '<span class="va__said"></span><span class="va__unsaid"></span>';
    sayEl.firstChild.textContent = words.slice(0, n).join("");
    sayEl.lastChild.textContent = words.slice(n).join("");
  }
  audio.addEventListener("timeupdate", revealWords);

  /* ---------- audio graph ---------- */
  function ensureAudio() {
    if (!ctx) {
      ctx = new AC();
      outSource = ctx.createMediaElementSource(audio);
      outAn = ctx.createAnalyser(); outAn.fftSize = 1024;
      outSource.connect(outAn); outAn.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
  }
  function ensureMic() {
    if (stream && stream.active) return Promise.resolve(stream);
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then(function (s) {
      stream = s;
      var src = ctx.createMediaStreamSource(s);
      micAn = ctx.createAnalyser(); micAn.fftSize = 1024;
      src.connect(micAn);
      return s;
    });
  }
  var buf = new Float32Array(1024);
  function rms(an) {
    if (!an) return 0;
    an.getFloatTimeDomainData(buf);
    var sum = 0;
    for (var i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    return Math.sqrt(sum / buf.length);
  }

  /* ---------- speaking ---------- */
  function speak(src, text, next) {
    ensureAudio();
    caption(null, text);
    audio.src = src;
    audio.onended = function () { sayEl.textContent = text; if (state === "speaking" || state === "greeting") next(); };
    return audio.play().catch(function () { sayEl.textContent = text; next(); });
  }
  function stopSpeaking() { audio.onended = null; audio.pause(); if (words.length) sayEl.textContent = words.join(""); }

  /* ---------- listening with voice activity detection ---------- */
  function listen() {
    if (state === "closed") return;
    ensureMic().then(function (s) {
      if (state === "closed") return;
      chunks = [];
      var types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"], type = "";
      for (var i = 0; i < types.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(types[i])) { type = types[i]; break; }
      try { recorder = new MediaRecorder(s, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined); }
      catch (e) { recorder = new MediaRecorder(s); }
      recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      recorder.onstop = onRecorded;
      recorder.start(250);
      vad = { start: performance.now(), last: performance.now(), floor: 0, n: 0, loudMs: 0, speech: false, quietSince: 0, cancel: false };
      setState("listening");
    }).catch(function () {
      setState("idle", "Microphone is blocked. Allow it in the address bar, or use the chat.");
    });
  }
  function stepVad(now) {
    var r = rms(micAn), v = vad, dt = Math.min(now - v.last, 100);
    var elapsed = (now - v.start) / 1000;
    v.last = now;
    if (elapsed < 0.3) { v.floor = (v.floor * v.n + r) / (v.n + 1); v.n++; return; }
    var th = Math.max(0.014, v.floor * 3);
    if (!v.speech) {
      // speech starts once there has been about 150 ms of sound above the room's noise level
      v.loudMs = r > th ? v.loudMs + dt : v.loudMs * 0.985;
      if (v.loudMs >= 150) { v.speech = true; setState("listening", "Listening… I'll answer when you pause"); }
      else if (elapsed > NO_SPEECH_SECS) { v.cancel = true; finishListening(); }
    } else {
      if (r < th * 0.7) { if (!v.quietSince) v.quietSince = now; else if (now - v.quietSince > END_SILENCE_MS) finishListening(); }
      else v.quietSince = 0;
    }
    if (elapsed > MAX_SECS) finishListening();
  }
  function finishListening() {
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }
  function onRecorded() {
    var v = vad || {}, mime = (recorder && recorder.mimeType) || "audio/webm";
    recorder = null; vad = null;
    if (state !== "listening") return;
    if (v.cancel || !v.speech) { setState("idle", "I'm here whenever you're ready · tap the orb"); return; }
    var blob = new Blob(chunks, { type: mime.split(";")[0] });
    if (blob.size < 1500) { setState("idle"); return; }
    ask(blob);
  }

  /* ---------- a conversation turn ---------- */
  function ask(blob) {
    setState("thinking");
    var ext = /mp4/.test(blob.type) ? "m4a" : /ogg/.test(blob.type) ? "ogg" : "webm";
    var fd = new FormData();
    fd.append("audio", blob, "speech." + ext);
    fd.append("system", AI.system);
    fd.append("history", JSON.stringify(AI.history()));
    AI.worker("/voice", fd).then(function (d) {
      if (state === "closed") return;
      if (!d.transcript) { caption("", d.error || "Sorry, I didn't catch that."); setState("idle", "Tap the orb and try again"); return; }
      caption(d.transcript, "");
      AI.record("user", d.transcript, { voice: true, lang: d.lang });
      AI.record("assistant", d.reply, { lang: d.lang });
      emotion = PALETTES[d.emotion] ? d.emotion : "warm";
      if (d.audio) {
        setState("speaking");
        speak("data:audio/" + (d.format === "wav" ? "wav" : "mpeg") + ";base64," + d.audio, d.reply, listen);
      } else {
        caption(null, d.reply); setState("idle");
      }
    }).catch(function (err) {
      if (state === "closed") return;
      caption("", err && err.status === 429 && err.message ? err.message : "My voice service isn't responding right now. You can still use the chat.");
      setState("idle", "Tap the orb to try again");
    });
  }

  /* ---------- orb animation (Siri-style wave) ---------- */
  var c2 = canvas.getContext("2d"), W = 0, H = 0;
  function fit() {
    var r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    c2.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!W) fit();
    var t = (now - t0) / 1000, target = 0.06;
    if (state === "listening") { if (vad) stepVad(now); target = Math.min(1, rms(micAn) * 7) + 0.05; }
    else if (state === "speaking" || state === "greeting") target = Math.min(1, rms(outAn) * 5) + 0.08;
    else if (state === "thinking") target = 0.22 + 0.1 * Math.sin(t * 5);
    level += (target - level) * (target > level ? 0.35 : 0.12);

    var pal = PALETTES[state === "listening" ? "listening" : state === "thinking" ? "thinking" : emotion];
    var mid = H / 2, A = Math.max(3, level * H * 0.44);
    c2.clearRect(0, 0, W, H);
    // glow
    var g = c2.createRadialGradient(W / 2, mid, 4, W / 2, mid, W * 0.45);
    g.addColorStop(0, hexA(pal[0], 0.18 + level * 0.25)); g.addColorStop(1, hexA(pal[0], 0));
    c2.fillStyle = g; c2.fillRect(0, 0, W, H);
    c2.globalCompositeOperation = "lighter";
    for (var k = 0; k < 4; k++) {
      var freq = 1.3 + k * 0.55, speed = (state === "thinking" ? 3.2 : 1.6) + k * 0.5, ph = k * 1.9, mul = [1, 0.78, 0.62, 0.48][k];
      c2.beginPath();
      for (var x = 0; x <= W; x += 3) {
        var u = x / W, env = Math.pow(Math.sin(Math.PI * u), 2.4);
        var y = Math.abs(Math.sin(u * Math.PI * 2 * freq + t * speed + ph)) * env * A * mul;
        x ? c2.lineTo(x, mid - y) : c2.moveTo(x, mid - y);
      }
      for (x = W; x >= 0; x -= 3) {
        u = x / W; env = Math.pow(Math.sin(Math.PI * u), 2.4);
        y = Math.abs(Math.sin(u * Math.PI * 2 * freq + t * speed + ph)) * env * A * mul;
        c2.lineTo(x, mid + y);
      }
      c2.closePath();
      var lg = c2.createLinearGradient(0, 0, W, 0);
      lg.addColorStop(0, hexA(pal[k], 0)); lg.addColorStop(0.5, hexA(pal[k], 0.62)); lg.addColorStop(1, hexA(pal[k], 0));
      c2.fillStyle = lg; c2.fill();
    }
    c2.globalCompositeOperation = "source-over";
    c2.fillStyle = "rgba(255,255,255," + (0.25 + level * 0.4).toFixed(3) + ")";
    c2.fillRect(W * 0.1, mid - 0.5, W * 0.8, 1);
  }
  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a.toFixed(3) + ")";
  }
  window.addEventListener("resize", function () { if (state !== "closed") fit(); });

  /* ---------- open / close ---------- */
  function open() {
    if (state !== "closed") return;
    if (AI.stop) AI.stop();
    lastFocus = document.activeElement;
    root.hidden = false;
    document.body.classList.add("va-open");
    hideHint();
    emotion = "warm";
    fit(); t0 = performance.now(); raf = requestAnimationFrame(frame);
    ensureAudio();
    var g = /^hi\b/i.test(navigator.language || "") ? GREETING.hi : GREETING.en;
    caption("", g.text);
    setState("greeting");
    // ask for the mic while the greeting plays, so listening starts right after it
    ensureMic().catch(function () {});
    speak(g.src, g.text, listen);
    setTimeout(function () { orbBtn.focus(); }, 50);
  }
  function close() {
    if (state === "closed") return;
    state = "closed";
    stopSpeaking();
    if (recorder && recorder.state !== "inactive") { recorder.onstop = null; recorder.stop(); }
    recorder = null; vad = null;
    if (stream) { stream.getTracks().forEach(function (tr) { tr.stop(); }); stream = null; micAn = null; }
    cancelAnimationFrame(raf);
    root.hidden = true;
    root.removeAttribute("data-state");
    document.body.classList.remove("va-open");
    if (ctx && ctx.state === "running") ctx.suspend();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  orbBtn.addEventListener("click", function () {
    if (state === "speaking" || state === "greeting") { stopSpeaking(); listen(); }
    else if (state === "listening") { if (vad) vad.speech = vad.speech || (performance.now() - vad.start > 900); finishListening(); }
    else if (state === "idle") listen();
  });
  document.getElementById("vaClose").addEventListener("click", close);
  document.getElementById("vaChat").addEventListener("click", function () { close(); if (AI.openChat) AI.openChat(); });
  root.querySelector(".va__scrim").addEventListener("click", close);
  document.addEventListener("keydown", function (e) {
    if (state === "closed") return;
    if (e.key === "Escape") close();
  });
  document.querySelectorAll("[data-open-voice]").forEach(function (b) {
    b.hidden = false;
    b.addEventListener("click", open);
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) close(); });

  /* ---------- first-visit hint next to the orb button ---------- */
  function hideHint() { if (hint) hint.classList.remove("is-on"); }
  if (hint && !sessionStorage.getItem("mg-va-hint")) {
    setTimeout(function () {
      if (state !== "closed" || document.body.classList.contains("chat-open")) return;
      hint.classList.add("is-on");
      try { sessionStorage.setItem("mg-va-hint", "1"); } catch (e) {}
      setTimeout(hideHint, 7000);
    }, 3500);
    hint.addEventListener("click", function () { hideHint(); open(); });
  }
})();
