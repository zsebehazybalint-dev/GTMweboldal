// Időpontfoglaló felület (idopontfoglalas.html). Az időtartam itt sehol nem szerepel.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var PHONE = "+36 70 276 9240";
  var data = null, week = 0, picked = null;
  var form = $("bookingForm"), status = $("bookingStatus");

  function post(url, body) {
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  function say(el, text, kind) { el.textContent = text; el.className = "form-status" + (kind ? " is-" + kind : ""); }
  function date(s) { return new Date(s + "T12:00:00Z"); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function fmt(s, opts) { opts.timeZone = "UTC"; return new Intl.DateTimeFormat("hu-HU", opts).format(date(s)); }
  function monday(s) { var d = date(s); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d; }
  function service() { var r = form.querySelector('input[name="szolgaltatas"]:checked'); return r ? r.value : ""; }
  function serviceName() { var r = form.querySelector('input[name="szolgaltatas"]:checked'); return r ? r.parentNode.textContent.trim() : ""; }

  function summary() {
    var el = $("bookingSummary");
    if (service() === "fek") el.textContent = "Fékjavítás – visszahívjuk, és telefonon egyeztetjük az időpontot.";
    else if (service() && picked) el.textContent = serviceName() + " – " + fmt(picked.nap, { month: "long", day: "numeric", weekday: "long" }) + ", " + picked.ido;
    else el.textContent = "Válasszon szolgáltatást és időpontot.";
    $("bookingSubmit").textContent = service() === "fek" ? "Visszahívást kérek" : "Időpont lefoglalása";
  }

  function render() {
    var start = monday(data.first);
    start.setUTCDate(start.getUTCDate() + week * 7);
    var days = [0, 1, 2, 3, 4].map(function (i) { var d = new Date(start); d.setUTCDate(d.getUTCDate() + i); return iso(d); });
    $("weekLabel").textContent = fmt(days[0], { month: "short", day: "numeric" }) + " – " + fmt(days[4], { month: "short", day: "numeric" });
    $("weekPrev").disabled = week === 0;
    $("weekNext").disabled = iso(new Date(start.getTime() + 7 * 86400000)) > data.last;
    var table = $("slotTable");
    table.textContent = "";
    var head = table.createTHead().insertRow();
    days.forEach(function (d) {
      var th = document.createElement("th");
      th.scope = "col";
      th.innerHTML = "<span></span><small></small>";
      th.firstChild.textContent = fmt(d, { weekday: "short" });
      th.lastChild.textContent = fmt(d, { month: "2-digit", day: "2-digit" });
      head.appendChild(th);
    });
    var bodyEl = table.createTBody();
    data.times.forEach(function (time) {
      var row = bodyEl.insertRow();
      days.forEach(function (d) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "slot";
        b.textContent = time;
        var free = (data.days[d] || []).indexOf(time) !== -1;
        b.disabled = !free;
        var chosen = !!picked && picked.nap === d && picked.ido === time;
        b.setAttribute("aria-pressed", String(chosen));
        b.setAttribute("aria-label", fmt(d, { month: "long", day: "numeric", weekday: "long" }) + " " + time + (free ? "" : ", nem foglalható"));
        b.addEventListener("click", function () {
          picked = { nap: d, ido: time };
          table.querySelectorAll('[aria-pressed="true"]').forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
          b.setAttribute("aria-pressed", "true");
          summary();
        });
        row.insertCell().appendChild(b);
      });
    });
  }

  function load() {
    return fetch("api/idopontok").then(function (r) { return r.json(); }).then(function (d) {
      if (!d.open) { $("bookingClosed").hidden = false; form.hidden = true; return; }
      data = d;
      if (picked && (d.days[picked.nap] || []).indexOf(picked.ido) === -1) picked = null;
      form.hidden = false;
      render();
      summary();
    }).catch(function () {
      $("bookingClosed").hidden = false;
      $("bookingClosed").querySelector("p").textContent = "Az időpontokat most nem tudjuk betölteni. Kérjük, hívjon minket: " + PHONE;
    });
  }

  function initBooking() {
    form.addEventListener("change", function (e) {
      if (e.target.name !== "szolgaltatas") return;
      $("slotStep").hidden = service() === "fek";
      summary();
    });
    $("weekPrev").addEventListener("click", function () { week--; render(); });
    $("weekNext").addEventListener("click", function () { week++; render(); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!service()) { say(status, "Válasszon szolgáltatást.", "error"); return; }
      if (service() !== "fek" && !picked) { say(status, "Válasszon időpontot a táblázatban.", "error"); return; }
      var body = { szolgaltatas: service(), elfogadom: form.elfogadom.checked };
      ["nev", "telefon", "email", "rendszam", "auto", "weboldal"].forEach(function (n) { body[n] = form.elements[n].value; });
      if (picked) { body.nap = picked.nap; body.ido = picked.ido; }
      var button = $("bookingSubmit");
      button.disabled = true;
      say(status, "Küldés…");
      post("api/foglalas", body).then(function (r) {
        button.disabled = false;
        if (!r.ok) {
          say(status, r.error || "Hiba történt. Hívjon minket: " + PHONE, "error");
          if (r.refresh) load();
          return;
        }
        var timed = service() !== "fek";
        $("doneTitle").textContent = timed ? "Az időpontját lefoglaltuk" : "Megkaptuk a kérését";
        $("doneText").textContent = (timed ? $("bookingSummary").textContent + ". " : "Hamarosan felhívjuk. ") +
          (r.emailSent ? "A visszaigazolást elküldtük e-mailben." : (timed ? "Kérjük, jegyezze fel az időpontot." : ""));
        $("doneCancel").hidden = !r.cancel;
        if (r.cancel) $("doneCancel").querySelector("a").href = r.cancel;
        form.hidden = true;
        $("bookingDone").hidden = false;
        $("bookingDone").focus();
      }).catch(function () {
        button.disabled = false;
        say(status, "Hiba történt. Hívjon minket: " + PHONE, "error");
      });
    });
    load();
  }

  // Lemondás az e-mailben kapott linkről. Csak gombnyomásra mond le (a levélszűrők megnyitják a linkeket).
  function initCancel(token) {
    var box = $("cancelBox"), text = $("cancelText"), button = $("cancelButton"), out = $("cancelStatus");
    box.hidden = false;
    post("api/lemondas", { token: token }).then(function (r) {
      if (r.error) { text.textContent = r.error; return; }
      text.textContent = r.service + " – " + r.date + ", " + r.time;
      if (r.status !== "booked") say(out, "Ez a foglalás már le van mondva.");
      else if (r.past) say(out, "Az időpont már elkezdődött vagy elmúlt, online nem mondható le.");
      else button.hidden = false;
    }).catch(function () { text.textContent = "Hiba történt. Hívjon minket: " + PHONE; });
    button.addEventListener("click", function () {
      button.disabled = true;
      post("api/lemondas", { token: token, megerosit: true }).then(function (r) {
        if (r.ok) { button.hidden = true; say(out, "Az időpontot lemondta.", "ok"); }
        else { button.disabled = false; say(out, r.error, "error"); }
      }).catch(function () { button.disabled = false; say(out, "Hiba történt. Hívjon minket: " + PHONE, "error"); });
    });
  }

  var token = new URLSearchParams(window.location.search).get("lemondas");
  if (token) initCancel(token); else initBooking();
})();
