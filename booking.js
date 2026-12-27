// Online időpontfoglalás – szerveroldal (Cloudflare Worker + SQLite-alapú Durable Object).
// Az időtartam csak itt és a műhely felületén jelenik meg, az ügyfél felé soha.
import { DurableObject } from "cloudflare:workers";

const SERVICES = {
  olajcsere: { name: "Olajcsere", duration: 90 },
  futomu: { name: "Futómű állítás", duration: 90 },
  automatavalto: { name: "Automata váltó olajcsere", duration: 90 },
  gumi: { name: "Gumiszerelés", duration: 90 },
  fek: { name: "Fékjavítás", duration: null }, // nincs időtartam: visszahívást kér
};
const OPEN = 8 * 60;
const LAST_START = 15 * 60 + 30;
const STEP = 30;
const BLOCK = 90;        // egy foglalás ennyit zár le (egyszerre egy autó)
const MAX_DAYS = 30;     // ennyi nappal előre lehet foglalni
const MAX_ACTIVE = 3;    // ennyi jövőbeli foglalása lehet egy telefonszámnak / e-mail-címnek

const ADDRESS = "6795 Bordány, Űrhajós utca 13.";
const PHONE = "+36 70 276 9240";
const COMPANY = "GTM Autószerviz Kft.\nSzékhely: 6795 Bordány, Toldy utca 15.\nCégjegyzékszám: 06-09-023987, adószám: 26198422-2-06";

/* ---------- Dátumok (Europe/Budapest) ---------- */
function now() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Budapest", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}
const toDate = (s) => new Date(s + "T12:00:00Z");
const addDays = (s, n) => new Date(toDate(s).getTime() + n * 86400000).toISOString().slice(0, 10);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toDate(s).getTime()) && toDate(s).toISOString().startsWith(s);
const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const longDate = (s) => new Intl.DateTimeFormat("hu-HU", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(toDate(s));

function holidays(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  const easter = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return [
    ...["01-01", "03-15", "05-01", "08-20", "10-23", "11-01", "12-25", "12-26"].map((d) => `${year}-${d}`),
    addDays(easter, -2), addDays(easter, 1), addDays(easter, 50),
  ];
}
const isWorkday = (s) => ![0, 6].includes(toDate(s).getUTCDay()) && !holidays(Number(s.slice(0, 4))).includes(s);
function firstBookable(today) {
  let d = addDays(today, 1);
  while (!isWorkday(d)) d = addDays(d, 1);
  return d;
}

/* ---------- Tároló: egyetlen példány, ezért nem lehet dupla foglalás ---------- */
export class BookingStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT, created INTEGER NOT NULL, date TEXT NOT NULL, start INTEGER,
      service TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL,
      plate TEXT NOT NULL, car TEXT NOT NULL, token TEXT NOT NULL, status TEXT NOT NULL)`);
    this.sql.exec("CREATE TABLE IF NOT EXISTS closed (date TEXT PRIMARY KEY)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS hits (key TEXT NOT NULL, ts INTEGER NOT NULL)");
  }

  rows(query, ...args) { return this.sql.exec(query, ...args).toArray(); }

  // Adatmegőrzés: az időpont után 1 évvel törlünk.
  purge() {
    this.sql.exec("DELETE FROM bookings WHERE date < ?", addDays(now().date, -365));
    this.sql.exec("DELETE FROM hits WHERE ts < ?", Date.now() - 3600000);
  }

  async ensureAlarm() {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 86400000);
  }
  async alarm() {
    this.purge();
    await this.ctx.storage.setAlarm(Date.now() + 86400000);
  }

  tooMany(key, limit) {
    this.sql.exec("DELETE FROM hits WHERE ts < ?", Date.now() - 3600000);
    return this.rows("SELECT COUNT(*) AS n FROM hits WHERE key = ?", key)[0].n >= limit;
  }
  hit(key) { this.sql.exec("INSERT INTO hits (key, ts) VALUES (?, ?)", key, Date.now()); }

  free(date, start) {
    return this.rows("SELECT 1 FROM bookings WHERE date = ? AND status = 'booked' AND start > ? AND start < ?",
      date, start - BLOCK, start + BLOCK).length === 0;
  }

  availability() {
    const today = now().date;
    const first = firstBookable(today), last = addDays(today, MAX_DAYS);
    const taken = this.rows("SELECT date, start FROM bookings WHERE status = 'booked' AND date >= ? AND date <= ?", first, last);
    const closed = new Set(this.rows("SELECT date FROM closed").map((r) => r.date));
    const days = {};
    for (let d = first; d <= last; d = addDays(d, 1)) {
      if (!isWorkday(d) || closed.has(d)) continue;
      const free = [];
      for (let s = OPEN; s <= LAST_START; s += STEP) {
        if (!taken.some((t) => t.date === d && t.start > s - BLOCK && t.start < s + BLOCK)) free.push(hhmm(s));
      }
      days[d] = free;
    }
    const times = [];
    for (let s = OPEN; s <= LAST_START; s += STEP) times.push(hhmm(s));
    return { today, first, last, times, days };
  }

  async book(b, ip) {
    await this.ensureAlarm();
    this.purge();
    if (this.tooMany("book:" + ip, 5)) return { error: "Túl sok foglalás érkezett erről a kapcsolatról. Kérjük, hívjon minket." };
    const today = now().date;
    const timed = SERVICES[b.service].duration !== null;
    if (timed) {
      if (b.date < firstBookable(today) || b.date > addDays(today, MAX_DAYS) || !isWorkday(b.date) ||
          this.rows("SELECT 1 FROM closed WHERE date = ?", b.date).length) {
        return { error: "Erre a napra nem lehet foglalni. Kérjük, válasszon másikat.", refresh: true };
      }
      if (!this.free(b.date, b.start)) return { error: "Ezt az időpontot közben lefoglalták. Kérjük, válasszon másikat.", refresh: true };
    }
    const active = this.rows(
      "SELECT COUNT(*) AS n FROM bookings WHERE status IN ('booked','callback') AND date >= ? AND (phone = ? OR email = ?)",
      today, b.phone, b.email)[0].n;
    if (active >= MAX_ACTIVE) return { error: "Ezzel a telefonszámmal vagy e-mail-címmel már több foglalás is van. Kérjük, hívjon minket." };
    this.hit("book:" + ip);
    this.sql.exec(
      "INSERT INTO bookings (created, date, start, service, name, phone, email, plate, car, token, status) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      Date.now(), timed ? b.date : today, timed ? b.start : null, b.service, b.name, b.phone, b.email, b.plate, b.car,
      b.token, timed ? "booked" : "callback");
    return { ok: true };
  }

  byToken(token) {
    const r = this.rows("SELECT date, start, service, status, name, phone, plate, car, email FROM bookings WHERE token = ? AND start IS NOT NULL", token)[0];
    if (!r) return null;
    const n = now();
    return { ...r, past: r.date < n.date || (r.date === n.date && r.start <= n.minutes) };
  }

  cancel(token) {
    const r = this.byToken(token);
    if (!r) return { error: "Nem találjuk ezt a foglalást." };
    if (r.status !== "booked") return { error: "Ez a foglalás már le van mondva." };
    if (r.past) return { error: "Az időpont már elkezdődött vagy elmúlt, online nem mondható le." };
    this.sql.exec("UPDATE bookings SET status = 'cancelled' WHERE token = ?", token);
    return { ok: true, booking: r };
  }

  /* ---------- A műhely felülete ---------- */
  adminList() {
    this.purge();
    const today = now().date;
    return {
      today,
      bookings: this.rows("SELECT id, date, start, service, name, phone, email, plate, car, status FROM bookings WHERE status = 'booked' AND date >= ? ORDER BY date, start", today),
      callbacks: this.rows("SELECT id, date, service, name, phone, email, plate, car FROM bookings WHERE status = 'callback' ORDER BY created"),
      cancelled: this.rows("SELECT date, start, service, name, phone FROM bookings WHERE status = 'cancelled' AND date >= ? ORDER BY date, start", today),
      closed: this.rows("SELECT date FROM closed WHERE date >= ? ORDER BY date", today).map((r) => r.date),
    };
  }

  // Telefonon egyeztetett időpont rögzítése, hogy online ne lehessen ráfoglalni.
  adminAdd(b) {
    if (!this.free(b.date, b.start)) return { error: "Ez az időpont ütközik egy meglévő foglalással." };
    this.sql.exec(
      "INSERT INTO bookings (created, date, start, service, name, phone, email, plate, car, token, status) VALUES (?,?,?,?,?,?,'','','',?,'booked')",
      Date.now(), b.date, b.start, b.service, b.name, b.phone, b.token);
    return { ok: true };
  }
  adminRemove(id) {
    this.sql.exec("UPDATE bookings SET status = CASE status WHEN 'callback' THEN 'done' ELSE 'cancelled' END WHERE id = ?", id);
    return { ok: true };
  }
  adminClose(date, closed) {
    if (closed) this.sql.exec("INSERT OR IGNORE INTO closed (date) VALUES (?)", date);
    else this.sql.exec("DELETE FROM closed WHERE date = ?", date);
    return { ok: true };
  }
  adminBlocked(ip) { return this.tooMany("admin:" + ip, 10); }
  adminFailed(ip) { this.hit("admin:" + ip); }
}

/* ---------- E-mail (Resend) ---------- */
async function sendMail(env, to, subject, text) {
  if (!env.RESEND_API_KEY || !to) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.MAIL_FROM || "GTM Autószerviz <idopont@gtmautoszerviz.hu>",
        to: [to], reply_to: "info@gtmautoszerviz.hu", subject, text,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.log("E-mail küldési hiba", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.log("E-mail küldési hiba", String(e));
    return false;
  }
}

// Az ügyfélnek szóló levélben nincs szabadon beírt szöveg (visszaélés ellen) és nincs időtartam.
function customerMail(b, origin) {
  const service = SERVICES[b.service].name;
  if (b.start === null) {
    return ["Visszahívást kért – GTM Autószerviz",
      `Kedves Ügyfelünk!\n\nMegkaptuk a kérését (${service}). Hamarosan felhívjuk, és egyeztetjük az időpontot.\n\nTelefon: ${PHONE}\n\n${COMPANY}\nAdatkezelés: ${origin}/adatvedelem.html`];
  }
  return [`Időpontfoglalás: ${longDate(b.date)}, ${hhmm(b.start)}`,
    `Kedves Ügyfelünk!\n\nAz időpontját lefoglaltuk.\n\nSzolgáltatás: ${service}\nNap: ${longDate(b.date)}\nIdőpont: ${hhmm(b.start)}\nHelyszín: ${ADDRESS}\nTelefon: ${PHONE}\n\nA foglalás díjmentes. Ha nem tud eljönni, az időpont kezdetéig itt mondhatja le:\n${origin}/idopontfoglalas.html?lemondas=${b.token}\n\nFoglalási feltételek: ${origin}/idopontfoglalas.html#feltetelek\nAdatkezelés: ${origin}/adatvedelem.html\n\n${COMPANY}`];
}
function shopDetails(b) {
  const s = SERVICES[b.service];
  const when = b.start === null ? "VISSZAHÍVÁST KÉR" : `${longDate(b.date)}, ${hhmm(b.start)}–${hhmm(b.start + BLOCK)}`;
  return `${when}\n${s ? s.name : b.service}\n\nNév: ${b.name}\nTelefon: ${b.phone}\nE-mail: ${b.email}\nRendszám: ${b.plate}\nAutó: ${b.car}`;
}

/* ---------- API ---------- */
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});
const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max);
const newToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
async function samePassword(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest("SHA-256", enc.encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}
function parseStart(v) {
  const m = /^(\d{2}):(\d{2})$/.exec(v || "");
  const min = m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  return min >= OPEN && min <= LAST_START && min % STEP === 0 ? min : null;
}

export async function handleApi(request, env, url) {
  const store = env.BOOKINGS.get(env.BOOKINGS.idFromName("gtm"));
  // Jelszó nélkül a műhely nem látná a foglalásokat, ezért addig zárva van.
  const isOpen = Boolean(env.ADMIN_PASSWORD);

  if (url.pathname === "/api/idopontok" && request.method === "GET") {
    return json(isOpen ? { open: true, ...(await store.availability()) } : { open: false });
  }
  if (request.method !== "POST" || !(request.headers.get("Content-Type") || "").startsWith("application/json")) {
    return json({ error: "Nem támogatott kérés." }, 405);
  }
  let body;
  try { body = await request.json(); } catch { return json({ error: "Hibás kérés." }, 400); }
  if (!body || typeof body !== "object") return json({ error: "Hibás kérés." }, 400);
  const ip = request.headers.get("CF-Connecting-IP") || "helyi";

  if (url.pathname === "/api/foglalas") {
    if (!isOpen) return json({ error: "Az online foglalás még nem elérhető." }, 503);
    if (body.weboldal) return json({ ok: true }); // csali mező: robot
    const service = Object.hasOwn(SERVICES, body.szolgaltatas) ? body.szolgaltatas : null;
    const b = {
      service,
      date: clean(body.nap, 10),
      start: parseStart(body.ido),
      name: clean(body.nev, 100),
      phone: clean(body.telefon, 30).replace(/[^\d+]/g, "").replace(/^06/, "+36"),
      email: clean(body.email, 120).toLowerCase(),
      plate: clean(body.rendszam, 15).toUpperCase(),
      car: clean(body.auto, 80),
      token: newToken(),
    };
    if (!service) return json({ error: "Válasszon szolgáltatást." }, 400);
    const timed = SERVICES[service].duration !== null;
    if (!timed) b.start = null;
    if (timed && (!isDate(b.date) || b.start === null)) return json({ error: "Válasszon időpontot." }, 400);
    if (b.name.length < 2 || b.phone.replace(/\D/g, "").length < 8 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(b.email) ||
        b.plate.length < 2 || b.car.length < 2) {
      return json({ error: "Kérjük, töltse ki helyesen az összes mezőt." }, 400);
    }
    if (body.elfogadom !== true) return json({ error: "A foglaláshoz fogadja el a feltételeket." }, 400);
    const result = await store.book(b, ip);
    if (result.error) return json(result, 409);
    const [subject, text] = customerMail(b, url.origin);
    const [emailSent] = await Promise.all([
      sendMail(env, b.email, subject, text),
      sendMail(env, env.MAIL_TO || "info@gtmautoszerviz.hu",
        timed ? `Új foglalás: ${b.date} ${hhmm(b.start)}` : "Visszahívást kérnek: fékjavítás",
        `${shopDetails(b)}\n\nNaptár: ${url.origin}/admin.html`),
    ]);
    return json({ ok: true, emailSent, cancel: timed ? "idopontfoglalas.html?lemondas=" + b.token : null });
  }

  if (url.pathname === "/api/lemondas") {
    const token = clean(body.token, 64);
    if (body.megerosit !== true) {
      const r = await store.byToken(token);
      if (!r) return json({ error: "Nem találjuk ezt a foglalást." }, 404);
      return json({ date: longDate(r.date), time: hhmm(r.start), service: SERVICES[r.service]?.name || r.service, status: r.status, past: r.past });
    }
    const result = await store.cancel(token);
    if (result.error) return json(result, 409);
    const b = result.booking;
    await sendMail(env, env.MAIL_TO || "info@gtmautoszerviz.hu", `Lemondás: ${b.date} ${hhmm(b.start)}`,
      `Lemondták ezt az időpontot, újra foglalható.\n\n${shopDetails(b)}`);
    return json({ ok: true });
  }

  if (url.pathname === "/api/admin") {
    if (!env.ADMIN_PASSWORD) return json({ error: "Nincs beállítva jelszó (ADMIN_PASSWORD)." }, 503);
    if (await store.adminBlocked(ip)) return json({ error: "Túl sok hibás próbálkozás. Próbálja egy óra múlva." }, 429);
    if (!(await samePassword(String(body.jelszo ?? ""), env.ADMIN_PASSWORD))) {
      await store.adminFailed(ip);
      return json({ error: "Hibás jelszó." }, 401);
    }
    if (body.muvelet === "hozzaad") {
      const b = {
        date: clean(body.nap, 10), start: parseStart(body.ido),
        service: clean(body.szolgaltatas, 40) || "egyeb",
        name: clean(body.nev, 100), phone: clean(body.telefon, 30), token: newToken(),
      };
      if (!isDate(b.date) || b.start === null || !b.name) return json({ error: "Nap, időpont és név szükséges." }, 400);
      const result = await store.adminAdd(b);
      if (result.error) return json(result, 409);
    } else if (body.muvelet === "torol") {
      await store.adminRemove(Number(body.id));
    } else if (body.muvelet === "lezar" || body.muvelet === "megnyit") {
      if (!isDate(clean(body.nap, 10))) return json({ error: "Adjon meg egy napot." }, 400);
      await store.adminClose(body.nap, body.muvelet === "lezar");
    }
    return json({ ...(await store.adminList()), services: Object.fromEntries(Object.entries(SERVICES).map(([k, v]) => [k, v.name])), block: BLOCK,
      email: Boolean(env.RESEND_API_KEY) });
  }

  return json({ error: "Nincs ilyen végpont." }, 404);
}
