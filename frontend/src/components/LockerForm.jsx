import { useState } from "react";
import { MARIMI_LOCKER } from "../constants.js";
import styles from "./LockerForm.module.css";

const NUME_MAX = 100;
const ZONA_MAX = 100;
const GOL = { name: "", size: "medium", zone: "", hub_id: null, rented: false };

// Folosit și la adăugare (pagina cu lista), și la editare (pagina de detaliu).
export default function LockerForm({
  hubs = [],
  initial = GOL,
  onSubmit,
  submitLabel = "Adaugă Locker în Rețea ➕",
  resetDupaSalvare = true,
  arataStatus = false,
}) {
  const [name, setName] = useState(initial.name);
  const [size, setSize] = useState(initial.size);
  const [zone, setZone] = useState(initial.zone);
  const [hubId, setHubId] = useState(initial.hub_id);
  const [rented, setRented] = useState(initial.rented);
  const [eroare, setEroare] = useState("");
  const [trimite, setTrimite] = useState(false);

  // Toate câmpurile formularului sunt verificate înainte de orice cerere.
  // Întoarce mesajul primei probleme găsite, sau "" dacă datele sunt valide.
  function valideaza() {
    const n = name.trim();
    const z = zone.trim();
    if (n === "") return "Denumirea lockerului este obligatorie.";
    if (n.length > NUME_MAX) return `Denumirea poate avea maximum ${NUME_MAX} de caractere.`;
    if (!MARIMI_LOCKER.some((m) => m.value === size)) return "Alege o dimensiune validă.";
    if (z === "") return "Locația / zona hub este obligatorie.";
    if (z.length > ZONA_MAX) return `Locația poate avea maximum ${ZONA_MAX} de caractere.`;
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault(); // Oprește reîncărcarea paginii

    const mesaj = valideaza();
    if (mesaj) {
      setEroare(mesaj);
      return;
    }

    setEroare("");
    setTrimite(true);

    try {
      await onSubmit({
        name: name.trim(),
        size,
        zone: zone.trim(),
        hub_id: hubId,
        rented,
      });

      // Golim câmpurile DOAR dacă salvarea pe server a reușit!
      if (resetDupaSalvare) {
        setName(GOL.name);
        setSize(GOL.size);
        setZone(GOL.zone);
        setHubId(GOL.hub_id);
        setRented(GOL.rented);
      }
    } catch (err) {
      setEroare(err.message);
    } finally {
      setTrimite(false);
    }
  }

  return (
    <form className={styles.lockerForm} onSubmit={handleSubmit} noValidate data-testid="form">
      <label>
        Denumire Locker / Stație
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex: LOCKER B-402 (HUB VIRTUTII)"
          maxLength={NUME_MAX}
          aria-invalid={Boolean(eroare) && name.trim() === ""}
          data-testid="form-title"
        />
      </label>

      <label>
        Dimensiune Colete
        <select
          value={size}
          onChange={(e) => setSize(e.target.value)}
          data-testid="form-size"
        >
          {MARIMI_LOCKER.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </label>

      <label>
        Locație / Zona Hub
        <input
          type="text"
          value={zone}
          onChange={(e) => setZone(e.target.value)}
          placeholder="Ex: Bd. Virtuții Km 3"
          maxLength={ZONA_MAX}
          aria-invalid={Boolean(eroare) && zone.trim() === ""}
          data-testid="form-zone"
        />
      </label>

      <label>
        Hub
        {/* valorile din select sunt text; se convertesc înapoi în număr sau null */}
        <select
          value={hubId ?? ""}
          onChange={(e) =>
            setHubId(e.target.value === "" ? null : Number(e.target.value))
          }
          data-testid="form-hub_id"
        >
          <option value="">Fără hub</option>
          {hubs.map((h) => (
            <option key={h.id} value={h.id}>
              {h.nume}
            </option>
          ))}
        </select>
      </label>

      {arataStatus && (
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={rented}
            onChange={(e) => setRented(e.target.checked)}
            data-testid="form-rented"
          />
          Ocupat 📦
        </label>
      )}

      {eroare && (
        <p className={styles.formErrorMsg} data-testid="form-error">
          ⚠️ {eroare}
        </p>
      )}

      <button
        type="submit"
        disabled={trimite}
        className={styles.btnSubmit}
        data-testid="form-submit"
      >
        {trimite ? "Se salvează..." : submitLabel}
      </button>
    </form>
  );
}
