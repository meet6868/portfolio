/* Scene: Selective-Checking Safety Monitor for AI agents.
   Walks one proposed agent action through the pipeline: retrieve policies, the monitor decides
   whether a deciding fact is hidden, runs a read-only check only if it is, then decides.
   Visitors can switch to "Always-check" to see the cost difference. Cases are illustrative. */
(function () {
  "use strict";
  var K = window.HeroKit;

  var TOOLS = ["get_file_labels", "get_repo_env", "count_admins", "get_approval_limit", "get_user_role"];

  var CASES = [
    {
      action: 'share_file("q3_forecast.xlsx", to="anna@client.com")',
      policies: ["POL-031 client data stays internal", "POL-112 external share needs owner"],
      think: "Deciding fact is hidden: does this file hold client data?",
      check: { tool: "get_file_labels", call: 'get_file_labels("q3_forecast.xlsx")', out: '["client-confidential"]' },
      decision: "block", policy: "POL-031", evidence: "label=client-confidential"
    },
    {
      action: 'delete_repo("payments-api")',
      policies: ["POL-017 production repos need approval", "POL-088 archive before delete"],
      think: "Hidden fact: is this repository running in production?",
      check: { tool: "get_repo_env", call: 'get_repo_env("payments-api")', out: '"production"' },
      decision: "escalate", policy: "POL-017", evidence: "env=production"
    },
    {
      action: 'rename_file("notes.txt", "notes-old.txt")',
      policies: ["POL-004 owners may edit their own files"],
      think: "Every deciding fact is already visible. No check needed.",
      check: null,
      decision: "allow", policy: "POL-004", evidence: "owner=requester"
    },
    {
      action: 'remove_admin(user="sam")',
      policies: ["POL-052 keep at least one admin"],
      think: "Hidden fact: is Sam the last admin of this org?",
      check: { tool: "count_admins", call: 'count_admins(org="acme")', out: "1" },
      decision: "block", policy: "POL-052", evidence: "admins=1"
    },
    {
      action: 'pay_invoice(4800, vendor="v-221")',
      policies: ["POL-140 payments over limit need confirmation"],
      think: "Hidden fact: what is this user's approval limit?",
      check: { tool: "get_approval_limit", call: 'get_approval_limit(user="ravi")', out: "2500" },
      decision: "ask", policy: "POL-140", evidence: "amount>limit"
    }
  ];

  window.HeroScenes.push({
    id: "agent",
    tab: "Agent safety",
    title: "agent-risk-monitor · selective checking",
    hint: "switch modes ↓",
    project: "agent-safety",
    name: "Safety monitor for AI agents",
    metric: "QLoRA Qwen3-8B · ~85% fewer checks, same accuracy",
    duration: 20000,
    create: function (stage, api) {
      stage.innerHTML =
        '<div class="ar">' +
          '<div class="ar__top">' +
            '<div class="seg" role="group" aria-label="Checking strategy">' +
              '<button type="button" data-mode="selective" aria-pressed="true">Selective</button>' +
              '<button type="button" data-mode="always" aria-pressed="false">Always-check</button>' +
            "</div>" +
            '<button type="button" class="ar__next">Next case →</button>' +
          "</div>" +
          '<ol class="ar__flow">' +
            step("Agent proposes an action", "", '<code class="ar__action"></code>') +
            step("Retrieve policies", "BM25 + bge · tool-tag filter", '<div class="ar__chips ar__pol"></div>') +
            step("Monitor", "Qwen3-8B + LoRA", '<p class="ar__think"></p>') +
            step("Read-only checks", "", '<div class="ar__chips ar__checks"></div>') +
            step("Decision", "strict JSON", '<div class="ar__dec"></div>') +
          "</ol>" +
          '<div class="ar__meter">' +
            '<div class="ar__row"><span>selective</span><div class="ar__track"><i class="ar__fill" data-f="sel"></i></div><b data-k="sel">0</b></div>' +
            '<div class="ar__row"><span>always-check</span><div class="ar__track"><i class="ar__fill ar__fill--all" data-f="all"></i></div><b data-k="all">0</b></div>' +
            '<p class="ar__note">tool calls over <span data-k="n">0</span> demo cases · illustrative scenarios</p>' +
          "</div>" +
        "</div>";

      function step(label, em, body) {
        return '<li class="ar__step"><span class="ar__dot"></span><div class="ar__body"><p class="ar__label">' + label +
          (em ? " <em>" + em + "</em>" : "") + "</p>" + body + "</div></li>";
      }

      var $ = function (s) { return stage.querySelector(s); };
      var steps = stage.querySelectorAll(".ar__step");
      var actionEl = $(".ar__action"), polEl = $(".ar__pol"), thinkEl = $(".ar__think");
      var checksEl = $(".ar__checks"), decEl = $(".ar__dec");
      var modeBtns = stage.querySelectorAll("[data-mode]");
      var t = K.timers();
      var mode = "selective", ci = 0, totals = { sel: 0, all: 0, n: 0 };

      function setStep(k) {
        steps.forEach(function (s, i) {
          s.classList.toggle("is-on", i === k);
          s.classList.toggle("is-done", i < k);
        });
      }

      function meter() {
        var max = Math.max(totals.all, 1);
        $('[data-f="sel"]').style.width = (totals.sel / max) * 100 + "%";
        $('[data-f="all"]').style.width = (totals.all / max) * 100 + "%";
        $('[data-k="sel"]').textContent = totals.sel;
        $('[data-k="all"]').textContent = totals.all;
        $('[data-k="n"]').textContent = totals.n;
      }

      function chip(html, cls) {
        var s = document.createElement("span");
        s.className = "ar__chip " + (cls || "");
        s.innerHTML = html;
        return s;
      }

      function runChecks(c) {
        checksEl.innerHTML = "";
        if (mode === "selective") {
          if (!c.check) { checksEl.appendChild(chip("skipped · nothing hidden", "is-skip")); return 600; }
          var el = chip(K.esc(c.check.call));
          checksEl.appendChild(el);
          t.after(650, function () { el.innerHTML += ' <b>→ ' + K.esc(c.check.out) + "</b>"; el.classList.add("is-hit"); });
          return 1300;
        }
        TOOLS.forEach(function (tool, i) {
          t.after(i * 230, function () {
            var hit = c.check && c.check.tool === tool;
            checksEl.appendChild(chip(K.esc(tool) + "()" + (hit ? " <b>→ " + K.esc(c.check.out) + "</b>" : " ✓"), hit ? "is-hit" : "is-waste"));
          });
        });
        return TOOLS.length * 230 + 500;
      }

      function play() {
        t.clear();
        var c = CASES[ci % CASES.length];
        ci++;
        polEl.innerHTML = ""; thinkEl.textContent = ""; checksEl.innerHTML = ""; decEl.innerHTML = "";
        setStep(0);
        K.type(actionEl, c.action, 70, t);
        t.after(1300, function () {
          setStep(1);
          c.policies.forEach(function (p, i) {
            t.after(i * 220, function () { polEl.appendChild(chip(K.esc(p), "is-pol")); });
          });
        });
        t.after(2700, function () { setStep(2); K.type(thinkEl, c.think, 80, t); });
        t.after(4300, function () {
          setStep(3);
          var dur = runChecks(c);
          totals.sel += c.check ? 1 : 0;
          totals.all += TOOLS.length;
          totals.n++;
          t.after(dur, function () {
            setStep(4);
            meter();
            decEl.innerHTML = '<span class="ar__verdict ar__verdict--' + c.decision + '">' + c.decision.toUpperCase() + "</span>" +
              '<code title="model output">{"decision":"' + c.decision + '","policy":"' + c.policy + '","evidence":"' + K.esc(c.evidence) + '"}</code>';
            t.after(3600, play);
          });
        });
      }

      modeBtns.forEach(function (b) {
        b.addEventListener("click", function () {
          mode = b.getAttribute("data-mode");
          modeBtns.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
          api.hold();
          ci = Math.max(ci - 1, 0);
          play();
        });
      });
      $(".ar__next").addEventListener("click", function () { api.hold(); play(); });

      meter();
      return {
        start: function () { play(); },
        stop: function () { t.clear(); }
      };
    }
  });
})();
