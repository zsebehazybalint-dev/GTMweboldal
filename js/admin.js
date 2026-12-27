// A műhely naptára (admin.html). Itt látszik az időtartam is.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var password = "", services = {}, block = 90;
  try { password = sessionStorage.getItem("gtm-admin") || ""; } catch (e) {}

  function hhmm(m) { return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
  function day(s) { return new Intl.DateTimeFormat("hu-HU", { timeZone: "UTC", month: "long", day: "numeric", weekday: "long" }).format(new Date(s + "T12:00:00Z")); }
  function el(tag, text, cls) { var x = document.createElement(tag); if (text) x.textContent = text; if (cls) x.className = cls; return x; }

  function call(extra) {
    var body = Object.assign({ jelszo: password }, extra || {});
    return fetch("api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d.error) { $("adminStatus").textContent = d.error; $("adminStatus").className = "form-status is-error"; return false; }
        $("adminStatus").textContent = "";
        try { sessionStorage.setItem("gtm-admin", password); } catch (e) {}
        show(d);
        return true;
      })
      .catch(function () { $("adminStatus").textContent = "Nem sikerült elérni a szervert."; return false; });
  }

  function card(b, title, action, question) {
    var c = el("div", "", "card");
    c.appendChild(el("h3", title));
    c.appendChild(el("p", (services[b.service] || "Egyéb") + " – " + b.name));
    var p = el("p");
    if (b.phone) { var a = el("a", b.phone); a.href = "tel:" + b.phone; p.appendChild(a); }
    if (b.email) { p.appendChild(el("br")); p.appendChild(document.createTextNode(b.email)); }
    if (b.plate || b.car) { p.appendChild(el("br")); p.appendChild(document.createTextNode([b.plate, b.car].filter(Boolean).join(" · "))); }
    c.appendChild(p);
    if (action) {
      var btn = el("button", action, "btn btn-secondary");
      btn.type = "button";
      btn.addEventListener("click", function () { if (window.confirm(question)) call({ muvelet: "torol", id: b.id }); });
      c.appendChild(btn);
    }
    return c;
  }

  function fill(id, items, empty) {
    var box = $(id);
    box.textContent = "";
    if (!items.length) box.appendChild(el("p", empty, "text-muted"));
    items.forEach(function (x) { box.appendChild(x); });
  }

  function show(d) {
    services = d.services; block = d.block;
    $("loginForm").hidden = true;
    $("adminArea").hidden = false;
    $("mailWarning").hidden = d.email;
    var select = $("a-szolg");
    if (!select.options.length) {
      Object.keys(services).forEach(function (k) { if (k !== "fek") select.add(new Option(services[k], k)); });
      select.add(new Option("Fékjavítás", "fek"));
      select.add(new Option("Egyéb", "egyeb"));
      for (var m = 480; m <= 930; m += 30) $("a-ido").add(new Option(hhmm(m), hhmm(m)));
    }
    var list = [], last = "";
    d.bookings.forEach(function (b) {
      if (b.date !== last) { list.push(el("h3", day(b.date), "admin-day")); last = b.date; }
      list.push(card(b, hhmm(b.start) + " – " + hhmm(b.start + block), "Törlés", "Biztosan törlöd? Az ügyfél erről nem kap levelet, hívd fel előtte."));
    });
    fill("adminBookings", list, "Nincs közelgő foglalás.");
    fill("adminCallbacks", d.callbacks.map(function (b) { return card(b, "Visszahívást kér (" + day(b.date) + ")", "Elintézve", "Elintézettnek jelölöd?"); }), "Nincs visszahívandó.");
    fill("adminCancelled", d.cancelled.map(function (b) { return card(b, day(b.date) + ", " + hhmm(b.start)); }), "Nincs lemondás.");
    fill("adminClosed", d.closed.map(function (date) {
      var b = el("button", day(date) + " – megnyitás", "btn btn-secondary");
      b.type = "button";
      b.addEventListener("click", function () { call({ muvelet: "megnyit", nap: date }); });
      return b;
    }), "Nincs lezárt nap.");
  }

  $("loginForm").addEventListener("submit", function (e) { e.preventDefault(); password = $("a-jelszo").value; call(); });
  $("addForm").addEventListener("submit", function (e) {
    e.preventDefault();
    call({ muvelet: "hozzaad", nap: $("a-nap").value, ido: $("a-ido").value, szolgaltatas: $("a-szolg").value, nev: $("a-nev").value, telefon: $("a-tel").value })
      .then(function (ok) { if (ok) { $("a-nev").value = ""; $("a-tel").value = ""; } });
  });
  $("closeForm").addEventListener("submit", function (e) { e.preventDefault(); call({ muvelet: "lezar", nap: $("a-zar").value }); });
  $("refresh").addEventListener("click", function () { call(); });
  if (password) call();
})();
