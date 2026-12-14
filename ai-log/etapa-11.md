# Stage 11: AI log

## Tools
- Geemini

## Conversations
- https://gemini.google.com/app/6010f7ee60bf6e33 (Stage 11: bcrypt, JWT, requireAuth middleware, ownership rule, AuthContext, protected routes, login and register pages)

## Key requests
### 1. Accounts, hashes and tokens on the backend
- Asked: Add register and login to the Express API, with password hashes and JWT, following the Stage 11 guide and keeping my theme (lockers).
- Got: `routes/auth.js` (`/auth/register`, `/auth/login`, `/auth/me`), `middleware/auth.js` (`requireAuth`), the `JWT_SECRET` check in `server.js`, `bcryptjs` and `jsonwebtoken` in `package.json`, and two demo users (`ana@lockerbox.local`, `bogdan@lockerbox.local`, password `parola123`, bcrypt hash) with the five lockers split between them in `schema.sql`.
- Changed or rejected: I added a maximum length for the name and for the password (bcrypt only uses the first 72 bytes), and a dummy hash comparison for unknown emails, so the response time does not show which accounts exist.

### 2. Ownership rule
- Asked: Make every locker belong to the user from the token, never to a `user_id` sent by the client.
- Got: `DEMO_USER_ID` replaced by `req.user.id` in the list, the read by id, the insert, the update and the delete; a locker of another user answers `404`.
- Changed or rejected: Added tests with two users (list separation, `404` on read, update and delete, ignored `user_id` in `POST` and `PATCH`).

### 3. Frontend: context, protected routes, forms
- Asked: Add login and register pages, a context with the current user and routes that need an account.
- Got: `AuthContext.jsx`, `ProtectedRoute.jsx` (redirect to `/login` and back to the requested page), `LoginPage.jsx`, `RegisterPage.jsx`, the token in `api.js` with automatic logout on `401`, the user name and `Ieșire` in the header.
- Changed or rejected: Kept the existing look: the forms reuse the colors and fonts of the theme, and the user name and the logout button sit next to the theme button.

## What I learned / what did not work
Learned that a password is never decrypted, only compared with `bcrypt.compare`, that a JWT is signed but not encrypted (so no secrets inside it), and that security must live on the server: hiding a page in React protects nothing, the middleware and `AND user_id = ?` do. Also why `404` is better than `403` for another user's item, and why an expired token must mean automatic logout. The schema script runs only on an empty volume, so after changing `schema.sql` the database needs `docker compose down -v`. A new dependency needs `npm install` in `backend/`, so that `package-lock.json` is updated before the commit.
