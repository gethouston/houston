// Step-by-step view for the "first agent in 7 steps" guide (en + es).
// Each page sets window.GUIDE_CFG = { key, guide, labels } before loading this.
// The empty catches guard analytics, localStorage and history calls that throw in
// private browsing or with blockers; none of them may stop the guide from working.
(function () {
  var cfg = window.GUIDE_CFG || {};
  var L = cfg.labels || {};
  var body = document.body;
  var lang = document.documentElement.lang || "en";
  var params = new URLSearchParams(location.search);

  function track(name, props) {
    var payload = props || {};
    if (window.posthog && window.posthog.capture) {
      try {
        window.posthog.capture(name, payload);
      } catch {}
    }
    if (typeof window.gtag === "function") {
      try {
        window.gtag("event", name, payload);
      } catch {}
    }
  }

  // Copy buttons on prompt blocks
  document.querySelectorAll(".prompt").forEach(function (p) {
    var t = p.querySelector(".txt");
    if (!t) return;
    var b = document.createElement("button");
    b.className = "copybtn";
    b.type = "button";
    b.textContent = L.copy;
    b.addEventListener("click", function () {
      var text = t.textContent.trim();
      function done() {
        b.textContent = L.copied;
        b.classList.add("ok");
        setTimeout(function () {
          b.textContent = L.copy;
          b.classList.remove("ok");
        }, 1600);
      }
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand("copy");
          done();
        } catch {}
        document.body.removeChild(ta);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fallback);
      } else {
        fallback();
      }
    });
    p.appendChild(b);
  });

  // Stepper
  var items = Array.prototype.slice.call(
    document.querySelectorAll(".gside .gs-item"),
  );
  var N = items.length;
  var gnav = document.getElementById("gnav");
  var prog = document.getElementById("gprog");
  var toggle = document.getElementById("gs-toggle");
  var hashMap = {};
  items.forEach(function (it, j) {
    hashMap[it.getAttribute("data-hash")] = j;
  });
  document.querySelectorAll("[data-pane][id]").forEach(function (e) {
    hashMap[e.id] = parseInt(e.getAttribute("data-pane"), 10);
  });
  var cur = 0,
    finished = false;

  function renderNav(i) {
    gnav.innerHTML = "";
    if (i > 0) {
      var p = document.createElement("button");
      p.className = "gprev";
      p.type = "button";
      p.textContent = "← " + L.prev;
      p.addEventListener("click", function () {
        show(cur - 1, true);
      });
      gnav.appendChild(p);
    }
    if (i < N - 1) {
      var n = document.createElement("button");
      n.className = "gnext";
      n.type = "button";
      n.innerHTML = L.next + ' <span aria-hidden="true">→</span>';
      n.addEventListener("click", function () {
        show(cur + 1, true);
      });
      gnav.appendChild(n);
    } else if (!finished) {
      var f = document.createElement("button");
      f.className = "gnext";
      f.type = "button";
      f.textContent = L.finish;
      f.addEventListener("click", function () {
        finished = true;
        track("guide_completed", { guide: cfg.guide, lang: lang });
        var m = document.createElement("span");
        m.className = "gdone-msg";
        m.textContent = L.finished;
        f.replaceWith(m);
      });
      gnav.appendChild(f);
    }
  }
  function show(i, user) {
    i = Math.max(0, Math.min(N - 1, i));
    cur = i;
    document.querySelectorAll("[data-pane]").forEach(function (e) {
      e.classList.remove("on");
    });
    document.querySelectorAll('[data-pane="' + i + '"]').forEach(function (e) {
      e.classList.add("on");
    });
    items.forEach(function (it, j) {
      it.classList.toggle("on", j === i);
      it.classList.toggle("done", j < i);
    });
    renderNav(i);
    if (prog) prog.style.width = (i / (N - 1)) * 100 + "%";
    var id = items[i].getAttribute("data-hash");
    if (user) {
      try {
        history.replaceState(null, "", "#" + id);
      } catch {}
      try {
        localStorage.setItem(cfg.key, String(i));
      } catch {}
      window.scrollTo({ top: 0 });
      track("guide_step_viewed", {
        guide: cfg.guide,
        step: id,
        step_index: i,
        lang: lang,
      });
    }
  }
  items.forEach(function (it, j) {
    it.addEventListener("click", function () {
      show(j, true);
    });
  });

  function applyFull(on) {
    body.classList.toggle("fullview", on);
    body.classList.toggle("stepper", !on);
    if (toggle) toggle.textContent = on ? L.step : L.full;
  }
  if (toggle)
    toggle.addEventListener("click", function () {
      applyFull(!body.classList.contains("fullview"));
    });

  // In-page links (the roadmap) jump to their step
  window.addEventListener("hashchange", function () {
    var id = location.hash.replace("#", "");
    if (Object.prototype.hasOwnProperty.call(hashMap, id))
      show(hashMap[id], true);
  });

  // ?print and the browser print dialog render the whole guide at once
  if (params.has("print")) {
    applyFull(true);
  } else {
    body.classList.add("stepper");
    var start = 0;
    var hid = location.hash.replace("#", "");
    if (Object.prototype.hasOwnProperty.call(hashMap, hid))
      start = hashMap[hid];
    else {
      try {
        start = parseInt(localStorage.getItem(cfg.key) || "0", 10) || 0;
      } catch {}
    }
    show(start, false);
  }
  window.addEventListener("beforeprint", function () {
    applyFull(true);
  });

  // PDF downloads
  document.querySelectorAll(".pdfbtn").forEach(function (a) {
    a.addEventListener("click", function () {
      track("guide_pdf_downloaded", { guide: cfg.guide, lang: lang });
    });
  });
})();
