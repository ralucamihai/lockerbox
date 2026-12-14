// Toate cererile HTTP stau aici; componentele nu apelează fetch direct.
export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

const TOKEN_KEY = "lockerbox_token";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null; // localStorage poate fi blocat de browser
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // fără localStorage, sesiunea durează doar până la reîncărcarea paginii
  }
}

// AuthProvider înregistrează aici o funcție de ieșire din cont, pentru 401
let onUnauthorized = () => {};
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

// Funcție comună: trimite JSON și aruncă eroare dacă răspunsul nu este 2xx
async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  if (!res.ok) {
    // API-ul propriu răspunde cu { error: "..." }
    const body = await res.json().catch(() => ({}));
    // Token expirat sau invalid pe o rută protejată: ieșire din cont
    if (res.status === 401 && token && !path.startsWith("/auth/")) {
      onUnauthorized();
    }
    throw new Error(body.error || `Eroare server: ${res.status}`);
  }

  // Tratăm cazurile de 204 No Content
  return res.status === 204 ? null : res.json();
}

// Autentificare
export function login(email, parola) {
  return request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, parola })
  });
}

export function register(nume, email, parola) {
  return request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ nume, email, parola })
  });
}

export function fetchMe() {
  return request("/auth/me");
}

// Lockere: fetchLockers, fetchLocker, createLocker, updateLocker, deleteLocker
// și fetchHubs rămân ca în Etapa 10.

export function fetchLockers() {
  return request("/lockers");
}

export function createLocker(locker) {
  return request("/lockers", {
    method: "POST",
    body: JSON.stringify(locker)
  });
}

export function updateLocker(id, changes) {
  return request(`/lockers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(changes)
  });
}

export function deleteLocker(id) {
  return request(`/lockers/${id}`, {
    method: "DELETE"
  });
}

export function fetchLocker(id) {
  return request(`/lockers/${id}`);
}

export function fetchHubs() {
  return request("/hubs");
}
