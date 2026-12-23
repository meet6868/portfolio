/* Scene: POSIX shell.
   Plays a short scripted session (pipes, background jobs, Ctrl-Z, pinfo), then hands the prompt to
   the visitor: a tiny pretend shell that answers questions about Meet. Click the terminal to type. */
(function () {
  "use strict";
  var K = window.HeroKit;

  var SCRIPT = [
    { cmd: "ls -la | grep .cpp | wc -l", out: ["7"] },
    { cmd: "sleep 30 &", out: ["[1] 48211"] },
    { cmd: "sort access.log | uniq -c | sort -nr > top.txt", out: [] },
    { cmd: "vim notes.md", out: ["^Z", "[2]+  Stopped                 vim notes.md"] },
    { cmd: "pinfo 48211", out: ["pid -- 48211", "Process Status -- S", "memory -- 6212 {Virtual Memory}", "Executable Path -- /usr/bin/sleep"] }
  ];
  var BUILTINS = ["help", "whoami", "ls", "cat", "projects", "skills", "contact", "pwd", "echo", "pinfo", "jobs", "history", "clear", "date"];

  window.HeroScenes.push({
    id: "shell",
    tab: "POSIX shell",
    title: "posix-shell · C++ · fork / exec / pipes / signals",
    hint: "click to type",
    project: "shell",
    name: "POSIX shell in C++",
    metric: "job control · N-stage pipes · signals · /proc",
    duration: 14000,
    create: function (stage, api) {
      stage.innerHTML =
        '<div class="sh">' +
          '<div class="sh__out mono"></div>' +
          '<label class="sh__line mono"><span class="sh__ps">meet@iiith:~/aos$</span>' +
          '<input class="sh__in" type="text" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Type a shell command" readonly></label>' +
        "</div>";
      var out = stage.querySelector(".sh__out"), input = stage.querySelector(".sh__in");
      var t = K.timers(), scripted = true, history = [], hIdx = 0, played = false;

      function print(text, cls) {
        var d = document.createElement("div");
        if (cls) d.className = cls;
        d.textContent = text;
        out.appendChild(d);
        while (out.children.length > 60) out.removeChild(out.firstChild);
        out.scrollTop = out.scrollHeight;
      }
      function echoCmd(cmd) { print("meet@iiith:~/aos$ " + cmd, "sh__cmd"); }

      function runScript(i) {
        if (!scripted) return;
        if (i >= SCRIPT.length) { handOver(); return; }
        var s = SCRIPT[i];
        K.type(input, s.cmd, 26, t, function () {
          t.after(380, function () {
            echoCmd(s.cmd); input.value = "";
            s.out.forEach(function (line, k) { t.after(k * 120, function () { print(line); }); });
            t.after(900 + s.out.length * 120, function () { runScript(i + 1); });
          });
        });
      }

      function handOver() {
        scripted = false;
        t.clear();
        input.value = "";
        input.readOnly = false;
        input.placeholder = "type help and press Enter";
        print("— your turn: this is a pretend shell about me. Try help —", "sh__note");
      }

      function projects() {
        return (window.PROJECTS || []).map(function (p) { return "  " + p.id.padEnd(14) + p.title; });
      }

      function exec(raw) {
        var cmd = raw.trim();
        echoCmd(cmd);
        if (!cmd) return;
        history.push(cmd); hIdx = history.length;
        var parts = cmd.split(/\s+/), name = parts[0], arg = parts.slice(1).join(" ");
        var R = {
          help: function () { return ["built-ins: " + BUILTINS.join("  ")]; },
          whoami: function () { return ["meet: M.Tech CSE @ IIIT Hyderabad, ex-ISRO SAC. Systems + ML."]; },
          ls: function () { return arg.indexOf("projects") === 0 ? projects() : ["about.txt  contact.txt  skills.txt  projects/"]; },
          projects: function () { return projects(); },
          skills: function () { return ["C++  Python  pthreads  gRPC  asyncio  Docker  Linux", "LLMs  QLoRA  RAG  Transformers  NLP  TensorFlow"]; },
          contact: function () { return ["ghelanimeet2002@gmail.com · github.com/meet6868"]; },
          cat: function () {
            if (arg === "about.txt") return ["I build distributed systems in C++ and Python, and do", "applied LLM / NLP research. Open to SDE & ML roles; can join immediately."];
            if (arg === "skills.txt") return R.skills();
            if (arg === "contact.txt") return R.contact();
            return ["cat: " + (arg || "") + ": No such file or directory"];
          },
          pwd: function () { return ["/home/meet/aos"]; },
          echo: function () { return [arg.replace(/^["']|["']$/g, "")]; },
          pinfo: function () { return ["pid -- 4242", "Process Status -- R+", "memory -- 8124 {Virtual Memory}", "Executable Path -- ~/aos/a.out"]; },
          jobs: function () { return ["[1]-  Running                 sleep 30 &", "[2]+  Stopped                 vim notes.md"]; },
          history: function () { return history.map(function (h, i) { return "  " + (i + 1) + "  " + h; }); },
          date: function () { return [new Date().toString()]; },
          clear: function () { out.innerHTML = ""; return []; },
          cd: function () { return []; },
          exit: function () { return ["logout? nice try. This shell lives inside the page."]; },
          sudo: function () { return ["meet is not in the sudoers file. This incident will be reported."]; }
        };
        var lines = R[name] ? R[name]() : [name + ": command not found (try help)"];
        lines.forEach(function (l) { print(l); });
      }

      input.addEventListener("keydown", function (e) {
        if (input.readOnly) return;
        api.hold();
        if (e.key === "Enter") { exec(input.value); input.value = ""; e.preventDefault(); }
        else if (e.key === "ArrowUp") { if (hIdx > 0) { hIdx--; input.value = history[hIdx]; } e.preventDefault(); }
        else if (e.key === "ArrowDown") { hIdx = Math.min(history.length, hIdx + 1); input.value = history[hIdx] || ""; e.preventDefault(); }
        else if (e.key === "Tab") {
          var m = BUILTINS.filter(function (b) { return b.indexOf(input.value) === 0; });
          if (input.value && m.length === 1) input.value = m[0] + " ";
          else if (input.value && m.length > 1) print(m.join("  "));
          e.preventDefault();
        } else if (e.key === "c" && e.ctrlKey) { echoCmd(input.value + "^C"); input.value = ""; e.preventDefault(); }
      });
      stage.addEventListener("click", function () {
        api.hold();
        if (scripted) handOver();
        input.focus();
      });

      return {
        start: function () {
          if (played || !scripted) return;
          played = true;
          runScript(0);
        },
        stop: function () {
          if (scripted) { t.clear(); played = false; out.innerHTML = ""; input.value = ""; }
        }
      };
    }
  });
})();
