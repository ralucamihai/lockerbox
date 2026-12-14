import { Router } from "express";
import { pool } from "../db.js";
import { SLOTS_IMPLICITE, parseId, valideazaLocker } from "../validation.js";

const router = Router();

// Regula de proprietate: fiecare interogare filtrează după req.user.id,
// adică după id-ul din token, niciodată după un user_id trimis de client.

// JOIN cu hubs, ca răspunsul să conțină și numele hub-ului
const SELECT_LOCKER = `
  SELECT l.id, l.name, l.rented, l.size, l.zone, l.hub_id,
         h.nume AS hub_nume,
         l.slots_small, l.slots_medium, l.slots_large, l.created_at
  FROM lockers l
  LEFT JOIN hubs h ON h.id = l.hub_id
`;

// Coloanele tabelei pentru fiecare câmp validat (listă albă fixă, scrisă în cod)
const COLOANE = ["name", "size", "zone", "rented", "hub_id"];
const CHEI_SLOTS = ["small", "medium", "large"];

// MariaDB întoarce BOOLEAN ca 0 sau 1, iar sloturile stau în trei coloane;
// frontendul primește forma din etapele anterioare: rented boolean și slots { ... }
function mapLocker(row) {
  const { slots_small, slots_medium, slots_large, ...rest } = row;
  return {
    ...rest,
    rented: Boolean(row.rented),
    slots: { small: slots_small, medium: slots_medium, large: slots_large },
  };
}

// Transformă datele validate într-un obiect { coloană: valoare }
function laColoane(date) {
  const coloane = {};
  for (const col of COLOANE) {
    if (date[col] !== undefined) coloane[col] = date[col];
  }
  if (date.slots) {
    for (const cheie of CHEI_SLOTS) {
      if (date.slots[cheie] !== undefined) {
        coloane[`slots_${cheie}`] = date.slots[cheie];
      }
    }
  }
  return coloane;
}

async function getLocker(id, userId) {
  const [rows] = await pool.query(
    `${SELECT_LOCKER} WHERE l.id = ? AND l.user_id = ?`,
    [id, userId]
  );
  return rows.length ? mapLocker(rows[0]) : null;
}

// Validează :id și încarcă elementul, sau răspunde cu 400 / 404
async function loadLocker(req, res) {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Id invalid" });
    return null;
  }
  const locker = await getLocker(id, req.user.id);
  if (!locker) {
    res.status(404).json({ error: "Lockerul nu există" });
    return null;
  }
  return locker;
}

// GET /lockers
router.get("/", async (req, res) => {
  const [rows] = await pool.query(
    `${SELECT_LOCKER} WHERE l.user_id = ? ORDER BY l.rented ASC, l.created_at DESC, l.id DESC`,
    [req.user.id]
  );
  res.json(rows.map(mapLocker));
});

// GET /lockers/:id
router.get("/:id", async (req, res) => {
  const locker = await loadLocker(req, res);
  if (locker) res.json(locker);
});

// POST /lockers
router.post("/", async (req, res) => {
  const { erori, date } = valideazaLocker(req.body ?? {});
  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }
  const slots = { ...SLOTS_IMPLICITE, ...date.slots };

  // Semnele de întrebare țin datele în afara textului SQL: fără SQL injection
  const [result] = await pool.query(
    `INSERT INTO lockers
       (user_id, hub_id, name, rented, size, zone, slots_small, slots_medium, slots_large)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.user.id,
      date.hub_id,
      date.name,
      date.rented,
      date.size,
      date.zone,
      slots.small,
      slots.medium,
      slots.large,
    ]
  );
  res.status(201).json(await getLocker(result.insertId, req.user.id));
});

// PATCH /lockers/:id (modificare parțială)
router.patch("/:id", async (req, res) => {
  const locker = await loadLocker(req, res);
  if (!locker) return;

  const { erori, date } = valideazaLocker(req.body ?? {}, { partial: true });
  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }

  const coloane = laColoane(date); // doar câmpurile acceptate de valideazaLocker
  const nume = Object.keys(coloane);
  if (nume.length === 0) {
    return res.status(400).json({ error: "Nimic de actualizat" });
  }

  // Numele coloanelor vin din lista albă de mai sus, iar valorile rămân parametri
  const set = nume.map((col) => `${col} = ?`).join(", ");
  await pool.query(
    `UPDATE lockers SET ${set} WHERE id = ? AND user_id = ?`,
    [...nume.map((col) => coloane[col]), locker.id, req.user.id]
  );
  res.json(await getLocker(locker.id, req.user.id));
});

// DELETE /lockers/:id
router.delete("/:id", async (req, res) => {
  const locker = await loadLocker(req, res);
  if (!locker) return;
  await pool.query("DELETE FROM lockers WHERE id = ? AND user_id = ?", [
    locker.id,
    req.user.id,
  ]);
  res.status(204).end();
});

export default router;
