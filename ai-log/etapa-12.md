# Stage 12: AI log

## Tools
- Gemini

## Conversations
- https://gemini.google.com/app/6010f7ee60bf6e33 (Stage 12: Dockerfiles, nginx, Docker Compose with three services, `.env.example`, retry on database connection, lock file fix)

## Key requests
### 1. Backend ready for a container
- Asked: Implement Stage 12 for my LockerBox project, following the guide.
- Got: `server.js` that retries the database connection (10 attempts, 3 seconds apart) instead of stopping at the first error, `backend/Dockerfile` (`node:22-alpine`, `npm ci --omit=dev`, runs as the `node` user) and `backend/.dockerignore`.
- Changed or rejected: <WRITE HERE what you changed or checked yourself>

### 2. Frontend image and nginx
- Asked: Serve the React app from nginx, without Node in the final image.
- Got: `frontend/Dockerfile` in two steps (Node builds, `nginx:1.27-alpine` serves), with `VITE_API_URL` as a build argument; `frontend/nginx.conf` with `try_files` for React Router (`/lockers/1` on reload) and long cache for `/assets/`; `frontend/.dockerignore`.
- Changed or rejected: The guide's example route is `/tasks/1`; for my theme the detail route is `/lockers/:id`, so I checked `/lockers/1`.

### 3. Compose with three services and `.env`
- Asked: Add the backend and the frontend to the existing `docker-compose.yml` and extend `.env.example`.
- Got: services `db`, `backend`, `frontend` with `depends_on: condition: service_healthy`, `DB_HOST: db`, `CORS_ORIGIN` on the frontend port, `VITE_API_URL` as build argument, `${VAR:?message}` for the secrets, port 3306 no longer published (kept as comments), `JWT_SECRET` (more than 32 characters), `JWT_EXPIRES_IN`, `FRONTEND_PORT` and `BACKEND_PORT` in `.env.example`.
- Changed or rejected: Kept the database name, user and passwords already used in Stages 10 and 11 (`lockerbox`, `parola123`), so the existing local volume keeps working. Removed `DB_PORT` from `.env.example` because the port is no longer published.

### 4. Clean install test and lock file
- Asked: Check that the project starts from zero, like on a clean clone.
- Got: `npm ci` failed in `frontend/` with two missing packages (`@emnapi/core`, `@emnapi/runtime`) because `package-lock.json` was out of sync; regenerated it with `npm install`, after which `npm ci` and `npm run build` pass for both projects. Also checked the API retry, nginx `try_files`, login with CORS from port 8080 and that data survives a database restart.
- Changed or rejected: <WRITE HERE what you ran yourself, for example `docker compose up --build` on a fresh clone>

## What I learned / what did not work
I learned that Docker Compose networking and browser networking use two different addresses: containers reach MariaDB at the service name `db`, while React in the browser calls `localhost:<port>`. Vite replaces `VITE_API_URL` during the frontend build, so it has to be passed as a build argument rather than a normal container run-time variable. I also learned why the multi-stage frontend image is useful: Node builds the React files, while the final nginx image only serves the static output and is much smaller.

Reloading a React Router URL such as `/lockers/1` initially returns to nginx, not to React; `try_files $uri $uri/ /index.html` sends unknown routes back to `index.html`, which lets React Router handle them. The `Cache-Control: public, immutable` rule is suitable for hashed files under `/assets/`, because their names change when their content changes.

For startup reliability, I used the database healthcheck together with `depends_on: condition: service_healthy` and ten retry attempts in `server.js`. This covers the extra time MariaDB needs to become ready instead of assuming that all containers start in the right order. The backend Dockerfile uses `npm ci --omit=dev`, runs as the non-root `node` user and copies only the production server files it needs.

I learned that `npm ci` is stricter than `npm install`: every dependency in `package.json` must match the lock file. The frontend lock file was out of sync and was missing `@emnapi/core` and `@emnapi/runtime`; running `npm install` regenerated it, after which clean installs and builds passed. I should not commit the real `.env`, but keep `.env.example` with public example values and generate a separate random `JWT_SECRET` of at least 32 characters for the local environment.

Finally, `schema.sql` is executed only when the MariaDB volume is empty. Rebuilding alone does not reset existing database data, while `docker compose down -v` removes the volume and runs the schema again from scratch. A normal `docker compose down` stops the containers without deleting that data.
