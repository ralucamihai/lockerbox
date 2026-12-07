# Stage 10: AI log

## Tools
- Gemini

## Conversations
- https://gemini.google.com/app/6010f7ee60bf6e33 (Stage 10: MariaDB in Docker, schema, JOIN, parameterized queries, reusable form, edit and delete on the detail page)

## Key requests
### 1. MariaDB in Docker and the schema
- Asked: Move the data of the Express API from memory to MariaDB running in Docker, using the Stage 10 guide and keeping my theme (lockers).
- Got: `docker-compose.yml` (image `mariadb:11.4`, volume, healthcheck, credentials from `.env`), `database/schema.sql` with three tables (`users`, `hubs`, `lockers`), foreign keys with `ON DELETE CASCADE` / `SET NULL`, an `ENUM` for the size and a `BOOLEAN` for `rented`, plus the five lockers of the old in-memory list as test data.
- Changed or rejected: The guide's second table `categorii` became `hubs` (column `hub_id`, joined name `hub_nume`), because a locker belongs to a hub. The slots stay in three columns (`slots_small`, `slots_medium`, `slots_large`) and the API still returns them as `slots: { small, medium, large }`. The last two lockers have no hub on purpose, to show the `LEFT JOIN`.

### 2. Backend on the database
- Asked: Replace the in-memory array with queries, without building SQL from client values, and keep the same routes and error codes.
- Got: `db.js` (pool), `server.js` that checks the connection before listening, `routes/lockers.js` with `SELECT_LOCKER` (`LEFT JOIN hubs`), `?` parameters everywhere, `mapLocker` (0/1 to boolean, slots back into an object), `routes/hubs.js`, `hub_id` validation, and the `ER_NO_REFERENCED_ROW_2` to `400` mapping in `app.js`.
- Changed or rejected: The `PATCH` column names come from a fixed list written in the code, not from the keys sent by the client. I also rewrote `backend/test/api.test.js`: the tests that need the database are skipped with a message when it is not running.

### 3. Frontend: reusable form, hub on the card, edit and delete
- Asked: Reuse the add form for editing and add `Editează` / `Șterge` on the detail page.
- Got: `LockerForm` with `initial`, `onSubmit`, hub select and the optional "Ocupat" checkbox; `LockerDetaliuPage` with a view mode and an edit mode, `confirm` before deleting and `navigate("/")` afterwards; the hub name on the card; `fetchHubs` in `api.js`; `tw.json` with `hub_id` and `categories`.
- Changed or rejected: Kept the existing look (same CSS variables and classes); the new buttons and the hub label reuse the colors of the theme.

## What I learned / what did not work
Learned why a pool is better than opening one connection per request, why `?` parameters keep user text out of the SQL command, what a `LEFT JOIN` keeps compared to an `INNER JOIN`, how `ON DELETE CASCADE` and `SET NULL` behave, and that `docker-entrypoint-initdb.d` runs the schema only on an empty volume (so `docker compose down -v` is the reset). MariaDB returns `BOOLEAN` as 0 or 1, so the server must convert it. A new dependency needs `npm install` in the same folder as the `package.json` that lists it, so that `package-lock.json` stays in sync.
