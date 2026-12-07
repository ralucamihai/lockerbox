import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import LockerForm from "../components/LockerForm.jsx";
import { deleteLocker, fetchHubs, fetchLocker, updateLocker } from "../api.js";
import { ETICHETE_MARIME } from "../constants.js";
import styles from "./LockerDetaliuPage.module.css";

export default function LockerDetaliuPage() {
  const { id } = useParams(); // text din URL, de exemplu "3"
  const navigate = useNavigate();
  const [locker, setLocker] = useState(null);
  const [hubs, setHubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editare, setEditare] = useState(false);

  // Se reîncarcă dacă se schimbă id-ul din adresă
  useEffect(() => {
    let ignore = false;

    Promise.all([fetchLocker(id), fetchHubs()])
      .then(([dateLocker, dateHubs]) => {
        if (!ignore) {
          setLocker(dateLocker);
          setHubs(dateHubs);
          setError(null); // o eroare de la un id anterior nu mai este valabilă
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [id]);

  // „Modifică” din CRUD
  async function handleSave(modificari) {
    const actualizat = await updateLocker(locker.id, modificari);
    setLocker(actualizat);
    setEditare(false);
  }

  async function handleDelete() {
    if (!window.confirm(`Ștergi „${locker.name}”?`)) return;
    try {
      await deleteLocker(locker.id);
      navigate("/"); // înapoi la listă după ștergere
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <p className="info" data-testid="loading">
        Se încarcă lockerul...
      </p>
    );
  }

  if (error && !locker) {
    return (
      <section className="american-panel">
        <p className="error" data-testid="error">
          Lockerul nu a putut fi încărcat: {error}
        </p>
        <Link to="/" className={styles.back}>
          ← Înapoi la listă
        </Link>
      </section>
    );
  }

  const slots = locker.slots || {};

  return (
    <section className={`american-panel ${styles.detail}`} data-testid="detail">
      <Link to="/" className={styles.back}>
        ← Înapoi la listă
      </Link>

      {editare ? (
        <>
          <h2>Editează locker</h2>
          <LockerForm
            hubs={hubs}
            initial={locker}
            onSubmit={handleSave}
            submitLabel="Salvează"
            resetDupaSalvare={false}
            arataStatus
          />
          <button
            type="button"
            className={styles.cancel}
            onClick={() => setEditare(false)}
          >
            Renunță
          </button>
        </>
      ) : (
        <>
          <h2
            className={locker.rented ? styles.rented : undefined}
            data-testid="detail-title"
          >
            {locker.name}
          </h2>

          <dl className={styles.fields}>
            <dt>Stare</dt>
            <dd>{locker.rented ? "OCUPAT 📦" : "LIBER 🔓"}</dd>

            <dt>Mărime</dt>
            <dd>
              <span className={`us-badge badge-${locker.size}`}>
                {ETICHETE_MARIME[locker.size] || locker.size}
              </span>
            </dd>

            <dt>Hub</dt>
            <dd>{locker.hub_nume ?? "Fără hub"}</dd>

            <dt>Locație</dt>
            <dd>📍 {locker.zone || "București Depot"}</dd>

            <dt>Compartimente libere</dt>
            <dd>
              S: {slots.small ?? 0} • M: {slots.medium ?? 0} • L: {slots.large ?? 0}
            </dd>

            <dt>Creat la</dt>
            <dd>{new Date(locker.created_at).toLocaleString("ro-RO")}</dd>

            <dt>ID</dt>
            <dd>{locker.id}</dd>
          </dl>

          {error && (
            <p className="error" data-testid="error">
              {error}
            </p>
          )}

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.edit}
              onClick={() => setEditare(true)}
              data-testid="detail-edit"
            >
              Editează ✏️
            </button>
            <button
              type="button"
              className="btn-danger"
              onClick={handleDelete}
              data-testid="detail-delete"
            >
              Șterge 🗑️
            </button>
          </div>
        </>
      )}
    </section>
  );
}
