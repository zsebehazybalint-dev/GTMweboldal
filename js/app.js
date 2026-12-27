// GTM Autószerviz — közös kliensoldali szkript (defer-rel töltve minden oldalon)
(function () {
  "use strict";

  // ======== ÉLESÍTÉS ELŐTT KITÖLTENDŐ ========
  // Formspree form endpoint. Regisztráció: formspree.io -> új form -> ide az URL.
  var FORMSPREE_ENDPOINT = "https://formspree.io/f/meakvplk";

  // A kanonikus domain egyetlen helye: domainváltás esetén csak itt kell cserélni,
  // és a sablonokban (canonical, og:url) ugyanezzel a szöveggel kell keresni-cserélni.
  var CANONICAL_ORIGIN = "https://gtmautoszerviz.hu";

  /* ---------- Téma-váltó gomb (a FOUC-mentes kezdeti állapotot a <head>
     inline bootstrap-szkriptje állítja be oldalbetöltéskor, ld. minden .html <head>-je) ---------- */
  function initTheme() {
    var root = document.documentElement;
    var btn = document.getElementById("themeToggle");
    if (!btn) return;
    var icon = btn.querySelector(".theme-icon");
    var label = btn.querySelector(".label");

    function currentTheme() {
      var attr = root.getAttribute("data-theme");
      if (attr === "dark" || attr === "light") return attr;
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }

    function applyUI(theme) {
      if (icon) icon.classList.toggle("is-dark", theme === "dark");
      if (label) label.textContent = theme === "dark" ? "Sötét" : "Világos";
      btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    }

    applyUI(currentTheme());

    btn.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try {
        localStorage.setItem("gtm-theme", next);
      } catch (e) {
        /* localStorage nem elérhető (pl. privát böngészés) — a téma csak a munkamenetben marad meg */
      }
      applyUI(next);
    });

    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var onChange = function (e) {
        var userChosen = false;
        try {
          userChosen = !!localStorage.getItem("gtm-theme");
        } catch (err) {}
        if (userChosen) return;
        root.setAttribute("data-theme", e.matches ? "dark" : "light");
        applyUI(e.matches ? "dark" : "light");
      };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* ---------- Mobilmenü (hamburger) ---------- */
  function initMobileNav() {
    var toggle = document.getElementById("navToggle");
    var nav = document.getElementById("mainNav");
    if (!toggle || !nav) return;

    var backdrop = document.createElement("div");
    backdrop.className = "nav-backdrop";
    backdrop.setAttribute("aria-hidden", "true");
    document.body.appendChild(backdrop);

    function setOpen(open) {
      toggle.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
      backdrop.classList.toggle("is-open", open);
      document.body.classList.toggle("nav-open", open);
    }

    toggle.addEventListener("click", function () {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    backdrop.addEventListener("click", function () { setOpen(false); });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  /* A "Szolgáltatások" az asztali hover/fókusz-flyoutot leszámítva egyszerű
     link a szolgaltatasok.html oldalra (lásd a .nav-top <a> elemet a
     fejlécben) - nincs hozzá külön JS-toggle, a flyout tisztán CSS-ből
     (:hover / :focus-within) nyílik, mobilon pedig a link egyszerűen
     navigál, ezért itt nincs más teendő. */

  /* ---------- UTM-megőrzés (spec 7.2) ---------- */
  function captureUtm() {
    try {
      var params = new URLSearchParams(window.location.search);
      var keys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
      var hasUtm = keys.some(function (k) { return params.has(k); });
      if (hasUtm) {
        var data = {};
        keys.forEach(function (k) { data[k] = params.get(k) || ""; });
        sessionStorage.setItem("gtm-utm", JSON.stringify(data));
      }
    } catch (e) {
      /* sessionStorage nem elérhető — az UTM-mezők üresen mennek tovább */
    }
  }

  function fillHiddenUtmFields(form) {
    try {
      var raw = sessionStorage.getItem("gtm-utm");
      if (!raw) return;
      var data = JSON.parse(raw);
      Object.keys(data).forEach(function (key) {
        var field = form.querySelector('[name="' + key + '"]');
        if (field) field.value = data[key];
      });
    } catch (e) {}
  }

  /* ---------- Kapcsolatfelvételi űrlap (Formspree, fetch + aria-live) ---------- */
  function initForm() {
    var form = document.getElementById("contactForm");
    if (!form) return;

    if (form.getAttribute("action").indexOf("XXXXXXXX") === -1) {
      // élesített endpoint esetén nincs teendő, a sablon action-je már helyes
    }

    fillHiddenUtmFields(form);

    var pageField = form.querySelector('[name="oldal_url"]');
    if (pageField) pageField.value = window.location.href;

    var status = document.getElementById("formStatus");

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (status) {
        status.innerHTML = '<span class="spinner" aria-hidden="true"></span>Küldés…';
        status.className = "form-status";
      }
      fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" }
      })
        .then(function (res) {
          if (res.ok) {
            window.location.href = "koszonjuk.html";
          } else {
            if (status) {
              status.textContent = "Hiba történt a küldéskor. Hívjon minket közvetlenül: +36 70 276 9240";
              status.className = "form-status is-error";
            }
          }
        })
        .catch(function () {
          if (status) {
            status.textContent = "Hiba történt a küldéskor. Hívjon minket közvetlenül: +36 70 276 9240";
            status.className = "form-status is-error";
          }
        });
    });
  }

  /* ---------- Galéria: nagyítás ---------- */
  function initLightbox() {
    var links = Array.prototype.slice.call(document.querySelectorAll("a[data-lightbox]"));
    if (!links.length || !window.HTMLDialogElement) return; // nélküle a link a nagy képet nyitja meg
    var dlg = document.createElement("dialog");
    dlg.className = "lightbox";
    dlg.setAttribute("aria-label", "Nagyított kép");
    dlg.innerHTML = '<div class="lightbox-frame"><img alt="">' +
      '<button type="button" class="lightbox-arrow prev" data-step="-1" aria-label="Előző kép">‹</button>' +
      '<button type="button" class="lightbox-arrow next" data-step="1" aria-label="Következő kép">›</button></div>' +
      '<p></p><div class="lightbox-actions">' +
      '<button type="button" class="btn btn-primary" data-close autofocus>Bezárás</button></div>';
    document.body.appendChild(dlg);
    var img = dlg.querySelector("img");
    var cap = dlg.querySelector("p");
    var current = 0;
    var request = 0;
    var set = links; // lapozás: a csoporton belül, különben a többi egyedi kép között
    function show(i) {
      current = (i + set.length) % set.length;
      var a = set[current];
      // Mindig friss <img>, és csak betöltés után tesszük be (és nyitjuk meg az
      // ablakot), így az előző kép nem villan fel.
      var next = new Image();
      next.alt = a.getAttribute("data-caption");
      next.src = a.getAttribute("href");
      var wanted = ++request;
      function swap() {
        if (wanted !== request) return; // közben másik képet kértek
        img.parentNode.replaceChild(next, img);
        img = next;
        resetZoom();
        cap.textContent = next.alt;
        if (!dlg.open) dlg.showModal();
      }
      if (next.decode) next.decode().then(swap, swap);
      else next.onload = next.onerror = swap;
    }
    function close() {
      if (dlg.classList.contains("is-closing")) return;
      dlg.classList.add("is-closing");
      window.setTimeout(function () {
        dlg.close();
        dlg.classList.remove("is-closing");
      }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300);
    }
    // A CSS overflow tiltása mellé: görgő és érintés se mozdítsa a hátteret (iOS Safari)
    ["wheel", "touchmove"].forEach(function (type) {
      dlg.addEventListener(type, function (e) { e.preventDefault(); }, { passive: false });
    });
    // Nagyítás a képen belül: két ujj, egérgörgő, dupla koppintás/kattintás; nagyítva húzással mozgatható.
    // Nem nagyított képnél a vízszintes húzás lapoz (csak többképes csoportnál).
    var frame = dlg.querySelector(".lightbox-frame");
    var scale = 1, tx = 0, ty = 0;
    var pointers = {}, start = null, gap = 0, lastTap = 0;
    function apply() {
      var mx = img.offsetWidth * (scale - 1) / 2, my = img.offsetHeight * (scale - 1) / 2;
      tx = Math.max(-mx, Math.min(mx, tx));
      ty = Math.max(-my, Math.min(my, ty));
      img.style.transform = scale > 1 ? "translate(" + tx + "px," + ty + "px) scale(" + scale + ")" : "";
      frame.classList.toggle("is-zoomed", scale > 1);
    }
    function resetZoom() { scale = 1; tx = ty = 0; pointers = {}; start = null; apply(); }
    function zoomAt(x, y, next) { // az (x, y) képernyőpont alatti részlet a helyén marad
      var r = frame.getBoundingClientRect();
      var px = x - (r.left + r.width / 2), py = y - (r.top + r.height / 2);
      next = Math.max(1, Math.min(4, next));
      tx = px - (px - tx) * next / scale;
      ty = py - (py - ty) * next / scale;
      scale = next;
      apply();
    }
    function two() {
      var k = Object.keys(pointers), a = pointers[k[0]], b = pointers[k[1]];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
    frame.addEventListener("wheel", function (e) {
      zoomAt(e.clientX, e.clientY, scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
    }, { passive: true });
    frame.addEventListener("dragstart", function (e) { e.preventDefault(); });
    frame.addEventListener("pointerdown", function (e) {
      if (e.target !== img || e.button > 0) return;
      img.setPointerCapture(e.pointerId);
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var n = Object.keys(pointers).length;
      start = n === 1 ? { x: e.clientX, y: e.clientY } : null;
      if (n === 2) gap = two().d;
    });
    frame.addEventListener("pointermove", function (e) {
      var p = pointers[e.pointerId];
      if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (Object.keys(pointers).length === 2) {
        var t = two();
        if (gap) zoomAt(t.x, t.y, scale * t.d / gap);
        gap = t.d;
      } else if (scale > 1) {
        tx += dx;
        ty += dy;
        apply();
      }
    });
    function release(e) {
      if (!pointers[e.pointerId]) return;
      delete pointers[e.pointerId];
      if (!start || e.type === "pointercancel") { start = null; return; }
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      start = null;
      if (Math.hypot(dx, dy) < 10) { // koppintás vagy kattintás
        if (e.timeStamp - lastTap < 320) {
          lastTap = 0;
          zoomAt(e.clientX, e.clientY, scale > 1 ? 1 : 2.5);
        } else lastTap = e.timeStamp;
      } else if (e.pointerType !== "mouse" && scale === 1 && set.length > 1 &&
                 Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        show(current + (dx < 0 ? 1 : -1));
      }
    }
    frame.addEventListener("pointerup", release);
    frame.addEventListener("pointercancel", release);
    dlg.addEventListener("cancel", function (e) { e.preventDefault(); close(); }); // Esc
    links.forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        var group = a.getAttribute("data-group");
        set = links.filter(function (l) { return l.getAttribute("data-group") === group; });
        // Előző/Következő csak a többképes csoportoknál látszik; egyedi képnél nincs lapozás
        if (!group) set = [a];
        Array.prototype.forEach.call(dlg.querySelectorAll("[data-step]"), function (b) {
          b.hidden = set.length < 2;
        });
        show(set.indexOf(a));
      });
    });
    dlg.addEventListener("click", function (e) {
      var step = e.target.getAttribute("data-step");
      if (step) show(current + Number(step));
      else if (e.target === dlg || e.target.className === "lightbox-actions" || e.target.hasAttribute("data-close")) close();
    });
    dlg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") show(current - 1);
      if (e.key === "ArrowRight") show(current + 1);
    });
  }

  /* ---------- Úttest-csík kisautója: a navigációt követi, oldalbetöltéskor beáll ----------
     Csak asztali méretnél fut (a .road-strip mobilon úgyis display:none, lásd CSS) — a
     prefers-reduced-motion globális szabálya a gördülést/kipufogófüstöt .001ms-re rövidíti. */
  function initRoadCar() {
    var strip = document.querySelector(".road-strip");
    var car = document.getElementById("roadCar");
    var nav = document.getElementById("mainNav");
    if (!strip || !car || !nav) return;
    if (!window.matchMedia || !window.matchMedia("(min-width: 1101px)").matches) return;

    var targets = Array.prototype.slice.call(
      nav.querySelectorAll(":scope > ul > li > a")
    );
    if (!targets.length) return;

    var lastX = null;

    function carWidth() {
      return car.getBoundingClientRect().width || 40;
    }

    function moveTo(targetEl) {
      if (!targetEl) return;
      var stripRect = strip.getBoundingClientRect();
      var elRect = targetEl.getBoundingClientRect();
      var centerX = (elRect.left + elRect.right) / 2 - stripRect.left;
      var x = Math.max(4, Math.min(stripRect.width - carWidth() - 4, centerX - carWidth() / 2));
      if (lastX !== null && x < lastX - 1) {
        car.classList.add("is-facing-left");
      } else if (lastX !== null && x > lastX + 1) {
        car.classList.remove("is-facing-left");
      }
      lastX = x;
      car.classList.add("is-moving");
      car.style.setProperty("--car-x", x + "px");
    }

    function restTarget() {
      var current = nav.querySelector('a[aria-current="page"]');
      if (current) {
        if (targets.indexOf(current) !== -1) return current;
        var dropdown = current.closest(".nav-dropdown");
        if (dropdown) {
          var btn = dropdown.querySelector(".nav-top");
          if (btn) return btn;
        }
      }
      return targets[0] || null;
    }

    car.addEventListener("transitionend", function (e) {
      if (e.propertyName === "transform") car.classList.remove("is-moving");
    });

    targets.forEach(function (el) {
      el.addEventListener("mouseenter", function () { moveTo(el); });
      el.addEventListener("focus", function () { moveTo(el); });
    });

    nav.addEventListener("mouseleave", function () { moveTo(restTarget()); });
    nav.addEventListener("focusout", function (e) {
      if (nav.contains(e.relatedTarget)) return;
      moveTo(restTarget());
    });

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        var rest = restTarget();
        if (!rest) return;
        car.style.transition = "none";
        moveTo(rest);
        /* force reflow, hogy a transition visszaálljon az átméretezés utáni mozgásokra */
        void car.offsetWidth;
        car.style.transition = "";
      }, 150);
    });

    // Kezdő "beguruló" animáció oldalbetöltéskor: a kocsi a bal szélről begördül a helyére.
    setTimeout(function () { moveTo(restTarget()); }, 450);
  }

  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    initMobileNav();
    captureUtm();
    initForm();
    initLightbox();
    initRoadCar();
  });

  window.GTM_SITE = { canonicalOrigin: CANONICAL_ORIGIN, formspreeEndpoint: FORMSPREE_ENDPOINT };
})();
