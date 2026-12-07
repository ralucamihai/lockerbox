// Teste automate: node --test (din folderul backend/)
// Testele care au nevoie de baza de date sunt sărite, cu mesaj, dacă aceasta nu rulează
// (pornire: docker compose up -d, din rădăcina repository-ului).
import "dotenv/config";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import app from "../src/app.js";
import { pool } from "../src/db.js";

let server;
let base;
let dbOk = false;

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
  await pool.end().catch(() => {});
});

async function call(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, res };
}

const post = (body) => call("/lockers", { method: "POST", body: JSON.stringify(body) });
const patch = (id, body) =>
  call(`/lockers/${id}`, { method: "PATCH", body: JSON.stringify(body) });

// Test care are nevoie de baza de date
function cuBaza(nume, fn) {
  test(nume, async (t) => {
    if (!dbOk) return t.skip("baza de date nu rulează (docker compose up -d)");
    await fn(t);
  });
}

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
    const r = await call("/lockers", { method: "POST" });
    assert.equal(r.status, 400);
  });

  test("POST cu JSON stricat → 400 cu { error }", async () => {
    const r = await call("/lockers", { method: "POST", body: "{nu e json" });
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
    assert.equal((await call("/lockers/abc")).status, 400);
    assert.equal((await call("/lockers/1.5")).status, 400);
    assert.equal((await call("/lockers/0")).status, 400);
    assert.equal((await call("/lockers/1 OR 1=1")).status, 400);
    const r = await call("/nu-exista");
    assert.equal(r.status, 404);
    assert.deepEqual(r.body, { error: "Ruta nu există" });
  });

  test("CORS: originea frontendului este permisă, inclusiv la preflight", async () => {
    const origin = "http://localhost:5173";
    const r = await call("/health", { headers: { Origin: origin } });
    assert.equal(r.res.headers.get("access-control-allow-origin"), origin);

    const pre = await fetch(`${base}/lockers/1`, {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "PATCH",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get("access-control-allow-origin"), origin);
    assert.match(pre.headers.get("access-control-allow-methods"), /PATCH/);
    assert.match(pre.headers.get("access-control-allow-methods"), /DELETE/);
  });
});

describe("API cu MariaDB (datele din database/schema.sql)", () => {
  cuBaza("GET /lockers întoarce lista, cu hub_nume adus prin JOIN", async () => {
    const r = await call("/lockers");
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.body) && r.body.length >= 3);
    const primul = r.body.find((l) => l.hub_id !== null);
    assert.equal(typeof primul.hub_nume, "string");
    assert.equal(typeof primul.rented, "boolean"); // nu 0 / 1
    assert.deepEqual(Object.keys(primul.slots).sort(), ["large", "medium", "small"]);
    // LEFT JOIN păstrează și lockerele fără hub
    assert.ok(r.body.some((l) => l.hub_id === null && l.hub_nume === null));
  });

  cuBaza("GET /hubs întoarce hub-urile", async () => {
    const r = await call("/hubs");
    assert.equal(r.status, 200);
    assert.ok(r.body.length >= 3);
    assert.ok(r.body.every((h) => Number.isInteger(h.id) && typeof h.nume === "string"));
  });

  cuBaza("ciclul complet: POST 201, GET 200, PATCH 200, DELETE 204, GET 404", async () => {
    // Elementul trimis de verificator: tw.json (title = name, done = rented, sample)
    const created = await post({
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
    assert.equal(typeof created.body.hub_nume, "string"); // citit după INSERT, cu JOIN
    assert.ok(Number.isInteger(created.body.id));
    assert.deepEqual(created.body.slots, { small: 3, medium: 2, large: 1 });

    const id = created.body.id;
    assert.equal((await call(`/lockers/${id}`)).status, 200);

    const patched = await patch(id, { rented: true });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.rented, true);
    assert.equal(patched.body.name, "Din test"); // restul câmpurilor rămân

    const slots = await patch(id, { slots: { small: 9 } });
    assert.deepEqual(slots.body.slots, { small: 9, medium: 2, large: 1 });

    const faraHub = await patch(id, { hub_id: null });
    assert.equal(faraHub.body.hub_id, null);
    assert.equal(faraHub.body.hub_nume, null);

    assert.equal((await call(`/lockers/${id}`, { method: "DELETE" })).status, 204);
    const dupa = await call(`/lockers/${id}`);
    assert.equal(dupa.status, 404);
    assert.deepEqual(dupa.body, { error: "Lockerul nu există" });
  });

  cuBaza("lista albă: id și câmpurile necunoscute sunt ignorate", async () => {
    const r = await post({ name: "Alb", id: 999, user_id: 7, isAdmin: true });
    assert.equal(r.status, 201);
    assert.notEqual(r.body.id, 999);
    assert.equal(r.body.user_id, undefined);
    assert.equal(r.body.isAdmin, undefined);
    await call(`/lockers/${r.body.id}`, { method: "DELETE" });
  });

  cuBaza("hub_id inexistent → 400 cu mesaj clar (nu 500)", async () => {
    const r = await post({ name: "Lab", hub_id: 99 });
    assert.equal(r.status, 400);
    assert.deepEqual(r.body, { error: "Hub-ul nu există" });
  });

  cuBaza("SQL injection: titlul cu comenzi SQL este salvat ca text simplu", async () => {
    const titlu = "x'); DROP TABLE lockers; -- \"ghilimele\"; punct și virgulă";
    const r = await post({ name: titlu });
    assert.equal(r.status, 201);
    const citit = await call(`/lockers/${r.body.id}`);
    assert.equal(citit.body.name, titlu);
    assert.equal((await call("/lockers")).status, 200); // tabela există în continuare

    // id-ul din adresă nu ajunge în SQL
    assert.notEqual((await call("/lockers/1%20OR%201=1")).status, 200);
    await call(`/lockers/${r.body.id}`, { method: "DELETE" });
  });

  cuBaza("PATCH: id inexistent → 404, {} → 400, valoare invalidă → 400 fără modificări", async () => {
    assert.equal((await call("/lockers/999999")).status, 404);
    assert.equal((await patch(999999, { rented: true })).status, 404);

    const before = (await call("/lockers/1")).body;
    assert.equal((await patch(1, {})).status, 400);
    assert.equal((await patch(1, { size: "gigant" })).status, 400);
    assert.deepEqual((await call("/lockers/1")).body, before);
  });
});
