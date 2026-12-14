// Teste automate: node --test (din folderul backend/)
// Testele care au nevoie de baza de date sunt sărite, cu mesaj, dacă aceasta nu rulează
// (pornire: docker compose up -d, din rădăcina repository-ului).
import "dotenv/config";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import { pool } from "../src/db.js";

// Secret doar pentru teste, dacă backend/.env nu există
process.env.JWT_SECRET ||= "secret-doar-pentru-teste-0123456789abcdef";

let server;
let base;
let dbOk = false;
const SUFIX = `${Date.now()}`;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://localhost:${server.address().port}`;
  try {
    await pool.query("SELECT 1");
    dbOk = true;
  } catch {
    dbOk = false;
  }
});

after(async () => {
  server.close();
  if (dbOk) {
    // conturile create de teste dispar, iar lockerele lor odată cu ele (ON DELETE CASCADE)
    await pool
      .query("DELETE FROM users WHERE email LIKE ?", [`%-${SUFIX}@lockerbox.test`])
      .catch(() => {});
  }
  await pool.end().catch(() => {});
});

async function call(path, options = {}) {
  const { token, ...rest } = options;
  const res = await fetch(`${base}${path}`, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...rest.headers,
    },
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, res };
}

// Token semnat local, pentru testele care nu ating baza de date
const tokenLocal = (id = 1) =>
  jwt.sign({ sub: id, email: "local@lockerbox.test" }, process.env.JWT_SECRET, {
    expiresIn: "5m",
  });

const post = (body, token = tokenLocal()) =>
  call("/lockers", { method: "POST", body: JSON.stringify(body), token });
const patch = (id, body, token = tokenLocal()) =>
  call(`/lockers/${id}`, { method: "PATCH", body: JSON.stringify(body), token });
const register = (nume, email, parola) =>
  call("/auth/register", { method: "POST", body: JSON.stringify({ nume, email, parola }) });
const login = (email, parola) =>
  call("/auth/login", { method: "POST", body: JSON.stringify({ email, parola }) });

// Test care are nevoie de baza de date
function cuBaza(nume, fn) {
  test(nume, async (t) => {
    if (!dbOk) return t.skip("baza de date nu rulează (docker compose up -d)");
    await fn(t);
  });
}

describe("Autentificare și middleware (fără baza de date)", () => {
  test("rutele protejate fără token → 401", async () => {
    for (const [metoda, cale] of [
      ["GET", "/lockers"],
      ["GET", "/lockers/1"],
      ["POST", "/lockers"],
      ["PATCH", "/lockers/1"],
      ["DELETE", "/lockers/1"],
      ["GET", "/auth/me"],
    ]) {
      const r = await call(cale, { method: metoda });
      assert.equal(r.status, 401, `${metoda} ${cale}`);
      assert.equal(typeof r.body.error, "string");
    }
  });

  test("token invalid, expirat, cu alt secret sau în alt format → 401", async () => {
    const expirat = jwt.sign({ sub: 1 }, process.env.JWT_SECRET, { expiresIn: -10 });
    const altSecret = jwt.sign({ sub: 1 }, "alt-secret-complet-diferit-0123456789abcdef");
    for (const token of ["abc", "a.b.c", expirat, altSecret]) {
      const r = await call("/lockers", { token });
      assert.equal(r.status, 401, token.slice(0, 20));
      assert.equal(r.body.error, "Token invalid sau expirat");
    }
    // fără cuvântul Bearer
    const r = await call("/lockers", { headers: { Authorization: tokenLocal() } });
    assert.equal(r.status, 401);
  });

  test("rutele publice rămân deschise: /health și /hubs nu cer token", async () => {
    assert.equal((await call("/health")).status, 200);
  });

  test("register cu date invalide → 400 (nu 500)", async () => {
    const invalide = [
      [{}],
      [{ nume: "", email: "a@b.ro", parola: "parola123" }],
      [{ nume: "Ion", email: "fara-arond", parola: "parola123" }],
      [{ nume: "Ion", email: "a@b", parola: "parola123" }],
      [{ nume: "Ion", email: "a@b.ro", parola: "scurta" }],
      [{ nume: "Ion", email: "a@b.ro", parola: "x".repeat(73) }],
      [{ nume: "x".repeat(101), email: "a@b.ro", parola: "parola123" }],
    ];
    for (const [body] of invalide) {
      const r = await call("/auth/register", { method: "POST", body: JSON.stringify(body) });
      assert.equal(r.status, 400, JSON.stringify(body).slice(0, 60));
      assert.equal(typeof r.body.error, "string");
    }
  });
});

describe("API fără baza de date (validare, rute, CORS)", () => {
  test("GET /health răspunde ok", async () => {
    const r = await call("/health");
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { status: "ok" });
  });

  test("POST cu obiect gol sau name gol → 400 cu { error }", async () => {
    for (const body of [{}, { name: "" }, { name: "   " }, { name: 5 }]) {
      const r = await post(body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(typeof r.body.error, "string");
    }
  });

  test("POST fără corp → 400 (nu 500)", async () => {
    const r = await call("/lockers", { method: "POST", token: tokenLocal() });
    assert.equal(r.status, 400);
  });

  test("POST cu JSON stricat → 400 cu { error }", async () => {
    const r = await call("/lockers", {
      method: "POST",
      body: "{nu e json",
      token: tokenLocal(),
    });
    assert.equal(r.status, 400);
    assert.equal(typeof r.body.error, "string");
  });

  test("valori invalide pentru size, zone, rented, slots, hub_id → 400", async () => {
    const invalide = [
      { name: "x", size: "huge" },
      { name: "x", zone: "   " },
      { name: "x", zone: 7 },
      { name: "x", rented: "da" },
      { name: "x", slots: { small: -1 } },
      { name: "x", slots: { medium: 1.5 } },
      { name: "x", slots: "multe" },
      { name: "x", hub_id: "1" },
      { name: "x", hub_id: 0 },
      { name: "x", hub_id: 1.5 },
      { name: "x", hub_id: 99999999999 },
      { name: "a".repeat(101) },
    ];
    for (const body of invalide) {
      const r = await post(body);
      assert.equal(r.status, 400, JSON.stringify(body));
    }
  });

  test("id invalid → 400, rută necunoscută → 404", async () => {
    const token = tokenLocal();
    assert.equal((await call("/lockers/abc", { token })).status, 400);
    assert.equal((await call("/lockers/1.5", { token })).status, 400);
    assert.equal((await call("/lockers/0", { token })).status, 400);
    assert.equal((await call("/lockers/1 OR 1=1", { token })).status, 400);
    const r = await call("/nu-exista");
    assert.equal(r.status, 404);
    assert.deepEqual(r.body, { error: "Ruta nu există" });
  });

  test("CORS: originea frontendului este permisă, inclusiv la preflight (fără token)", async () => {
    const origin = "http://localhost:5173";
    const r = await call("/health", { headers: { Origin: origin } });
    assert.equal(r.res.headers.get("access-control-allow-origin"), origin);

    // Preflight-ul nu poartă antetul Authorization și nu trebuie să primească 401
    const pre = await fetch(`${base}/lockers/1`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "PATCH",
        "Access-Control-Request-Headers": "content-type,authorization",
      },
    });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get("access-control-allow-origin"), origin);
    assert.match(pre.headers.get("access-control-allow-methods"), /PATCH/);
    assert.match(pre.headers.get("access-control-allow-methods"), /DELETE/);
    assert.match(pre.headers.get("access-control-allow-headers"), /authorization/i);
  });
});

describe("Conturi și proprietatea datelor (cu MariaDB)", () => {
  cuBaza("register: 201, token + user fără hash; în baza de date apare doar hash-ul bcrypt", async () => {
    const email = `ion-${SUFIX}@lockerbox.test`;
    const r = await register("Ion Test", email, "parolaSecreta1");
    assert.equal(r.status, 201);
    assert.equal(typeof r.body.token, "string");
    assert.equal(r.body.token.split(".").length, 3);
    assert.deepEqual(Object.keys(r.body.user).sort(), ["email", "id", "nume"]);
    assert.ok(!JSON.stringify(r.body).includes("parolaSecreta1"));
    assert.ok(!JSON.stringify(r.body).includes("parola_hash"));

    const [rows] = await pool.query("SELECT parola_hash FROM users WHERE email = ?", [email]);
    assert.match(rows[0].parola_hash, /^\$2[aby]\$/);
    assert.ok(!rows[0].parola_hash.includes("parolaSecreta1"));
  });

  cuBaza("register cu același email (și cu litere mari) → 409", async () => {
    const email = `dublu-${SUFIX}@lockerbox.test`;
    assert.equal((await register("A", email, "parolaSecreta1")).status, 201);
    const r = await register("B", email.toUpperCase(), "altaParola123");
    assert.equal(r.status, 409);
    assert.equal(r.body.error, "Există deja un cont cu acest email");
  });

  cuBaza("login: 200 cu token; parolă greșită și email inexistent → 401 cu același mesaj", async () => {
    const email = `login-${SUFIX}@lockerbox.test`;
    await register("Login Test", email, "parolaSecreta1");

    const ok = await login(email, "parolaSecreta1");
    assert.equal(ok.status, 200);
    assert.equal(typeof ok.body.token, "string");
    assert.equal(ok.body.user.email, email);

    const gresita = await login(email, "gresita-gresita");
    const inexistent = await login(`nimeni-${SUFIX}@lockerbox.test`, "parolaSecreta1");
    const lipsa = await login("", "");
    for (const r of [gresita, inexistent, lipsa]) {
      assert.equal(r.status, 401);
      assert.deepEqual(r.body, { error: "Email sau parolă greșită" });
    }
  });

  cuBaza("conturile demo (Ana și Bogdan, parola123) se pot autentifica", async () => {
    for (const email of ["ana@lockerbox.local", "bogdan@lockerbox.local"]) {
      const r = await login(email, "parola123");
      assert.equal(r.status, 200, email);
    }
  });

  cuBaza("GET /auth/me întoarce utilizatorul din token", async () => {
    const { body } = await login("ana@lockerbox.local", "parola123");
    const me = await call("/auth/me", { token: body.token });
    assert.equal(me.status, 200);
    assert.equal(me.body.email, "ana@lockerbox.local");
    assert.equal(me.body.parola_hash, undefined);
  });

  cuBaza("Ana și Bogdan văd liste diferite, fără elemente comune", async () => {
    const ana = (await login("ana@lockerbox.local", "parola123")).body.token;
    const bogdan = (await login("bogdan@lockerbox.local", "parola123")).body.token;
    const listaAna = (await call("/lockers", { token: ana })).body;
    const listaBogdan = (await call("/lockers", { token: bogdan })).body;
    assert.ok(listaAna.length >= 3 && listaBogdan.length >= 2);
    const idAna = new Set(listaAna.map((l) => l.id));
    assert.ok(listaBogdan.every((l) => !idAna.has(l.id)));
  });

  cuBaza("elementul altui utilizator: 404 la GET, PATCH și DELETE, fără nicio modificare", async () => {
    const a = (await register("A", `a-${SUFIX}@lockerbox.test`, "parolaSecreta1")).body.token;
    const b = (await register("B", `b-${SUFIX}@lockerbox.test`, "parolaSecreta2")).body.token;

    const creat = await post({ name: "Al lui A", zone: "Zona A" }, a);
    assert.equal(creat.status, 201);
    const id = creat.body.id;

    // B nu vede elementul în listă
    const listaB = (await call("/lockers", { token: b })).body;
    assert.ok(!listaB.some((l) => l.id === id));

    // B primește 404 (nu 403: nu se confirmă nici existența)
    assert.equal((await call(`/lockers/${id}`, { token: b })).status, 404);
    assert.equal((await patch(id, { rented: true }, b)).status, 404);
    assert.equal((await call(`/lockers/${id}`, { method: "DELETE", token: b })).status, 404);

    // elementul lui A este neschimbat
    const dupa = await call(`/lockers/${id}`, { token: a });
    assert.equal(dupa.status, 200);
    assert.equal(dupa.body.rented, false);
    assert.equal(dupa.body.name, "Al lui A");
  });

  cuBaza("user_id trimis de client este ignorat: elementul aparține utilizatorului din token", async () => {
    const a = (await register("A2", `a2-${SUFIX}@lockerbox.test`, "parolaSecreta1")).body.token;
    const ana = (await login("ana@lockerbox.local", "parola123")).body.token;

    const r = await post({ name: "Furat?", zone: "Z", user_id: 1 }, a);
    assert.equal(r.status, 201);
    assert.equal(r.body.user_id, undefined);

    // nu a ajuns în lista Anei (user_id: 1), ci în a lui A2
    const listaAna = (await call("/lockers", { token: ana })).body;
    assert.ok(!listaAna.some((l) => l.id === r.body.id));
    assert.equal((await call(`/lockers/${r.body.id}`, { token: a })).status, 200);

    // nici prin PATCH nu se poate muta elementul la alt utilizator
    const p = await patch(r.body.id, { user_id: 1 }, a);
    assert.notEqual(p.status, 500);
    assert.equal((await call(`/lockers/${r.body.id}`, { token: a })).status, 200);
    assert.equal((await call(`/lockers/${r.body.id}`, { token: ana })).status, 404);
  });

  cuBaza("un cont nou are lista goală", async () => {
    const t = (await register("Nou", `nou-${SUFIX}@lockerbox.test`, "parolaSecreta1")).body.token;
    const r = await call("/lockers", { token: t });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, []);
  });
});

describe("API cu MariaDB (datele din database/schema.sql)", () => {
  let token;

  before(async () => {
    if (!dbOk) return;
    const r = await register("Crud Test", `crud-${SUFIX}@lockerbox.test`, "parolaSecreta1");
    token = r.body.token;
  });

  const get = (cale) => call(cale, { token });
  const del = (cale) => call(cale, { method: "DELETE", token });
  const crea = (body) => post(body, token);
  const modifica = (id, body) => patch(id, body, token);

  cuBaza("GET /hubs întoarce hub-urile (rută publică)", async () => {
    const r = await call("/hubs");
    assert.equal(r.status, 200);
    assert.ok(r.body.length >= 3);
    assert.ok(r.body.every((h) => Number.isInteger(h.id) && typeof h.nume === "string"));
  });

  cuBaza("lista contului demo conține hub_nume (JOIN) și păstrează lockerele fără hub", async () => {
    const ana = (await login("ana@lockerbox.local", "parola123")).body.token;
    const bogdan = (await login("bogdan@lockerbox.local", "parola123")).body.token;
    const listaAna = (await call("/lockers", { token: ana })).body;
    const primul = listaAna.find((l) => l.hub_id !== null);
    assert.equal(typeof primul.hub_nume, "string");
    assert.equal(typeof primul.rented, "boolean");
    assert.deepEqual(Object.keys(primul.slots).sort(), ["large", "medium", "small"]);
    const listaBogdan = (await call("/lockers", { token: bogdan })).body;
    assert.ok(listaBogdan.some((l) => l.hub_id === null && l.hub_nume === null));
  });

  cuBaza("ciclul complet: POST 201, GET 200, PATCH 200, DELETE 204, GET 404", async () => {
    const created = await crea({
      name: "Din test",
      rented: false,
      size: "medium",
      zone: "București Depot",
      hub_id: 1,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.name, "Din test");
    assert.equal(created.body.rented, false);
    assert.equal(created.body.hub_id, 1);
    assert.equal(typeof created.body.hub_nume, "string");
    assert.ok(Number.isInteger(created.body.id));
    assert.deepEqual(created.body.slots, { small: 3, medium: 2, large: 1 });

    const id = created.body.id;
    assert.equal((await get(`/lockers/${id}`)).status, 200);

    const patched = await modifica(id, { rented: true });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.rented, true);
    assert.equal(patched.body.name, "Din test");

    const slots = await modifica(id, { slots: { small: 9 } });
    assert.deepEqual(slots.body.slots, { small: 9, medium: 2, large: 1 });

    const faraHub = await modifica(id, { hub_id: null });
    assert.equal(faraHub.body.hub_id, null);
    assert.equal(faraHub.body.hub_nume, null);

    assert.equal((await del(`/lockers/${id}`)).status, 204);
    const dupa = await get(`/lockers/${id}`);
    assert.equal(dupa.status, 404);
    assert.deepEqual(dupa.body, { error: "Lockerul nu există" });
  });

  cuBaza("lista albă: id și câmpurile necunoscute sunt ignorate", async () => {
    const r = await crea({ name: "Alb", id: 999, user_id: 7, isAdmin: true });
    assert.equal(r.status, 201);
    assert.notEqual(r.body.id, 999);
    assert.equal(r.body.user_id, undefined);
    assert.equal(r.body.isAdmin, undefined);
    await del(`/lockers/${r.body.id}`);
  });

  cuBaza("hub_id inexistent → 400 cu mesaj clar (nu 500)", async () => {
    const r = await crea({ name: "Lab", hub_id: 99999 });
    assert.equal(r.status, 400);
    assert.deepEqual(r.body, { error: "Hub-ul nu există" });
  });

  cuBaza("SQL injection: titlul cu comenzi SQL este salvat ca text simplu", async () => {
    const titlu = "x'); DROP TABLE lockers; -- \"ghilimele\"; punct și virgulă";
    const r = await crea({ name: titlu });
    assert.equal(r.status, 201);
    const citit = await get(`/lockers/${r.body.id}`);
    assert.equal(citit.body.name, titlu);
    assert.equal((await get("/lockers")).status, 200);
    assert.notEqual((await get("/lockers/1%20OR%201=1")).status, 200);
    await del(`/lockers/${r.body.id}`);
  });

  cuBaza("PATCH: id inexistent → 404, {} → 400, valoare invalidă → 400 fără modificări", async () => {
    assert.equal((await get("/lockers/999999")).status, 404);
    assert.equal((await modifica(999999, { rented: true })).status, 404);

    const r = await crea({ name: "Stabil" });
    const before = (await get(`/lockers/${r.body.id}`)).body;
    assert.equal((await modifica(r.body.id, {})).status, 400);
    assert.equal((await modifica(r.body.id, { size: "gigant" })).status, 400);
    assert.deepEqual((await get(`/lockers/${r.body.id}`)).body, before);
  });
});
