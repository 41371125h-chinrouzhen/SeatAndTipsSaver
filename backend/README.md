# SeatSaver × TIPS SAVER PostgreSQL API Backend

A runnable **Node.js / Express / PostgreSQL API implementation** for the three-site project. This folder contains actual route handlers, migration SQL, database seed, and unit tests. It is not a hosted service; database credentials and a PostgreSQL instance must be supplied locally.

## Setup

**Prerequisites:** Node.js 20+, PostgreSQL 15+ running locally, npm.

1. Create an empty PostgreSQL database named `seatsaver` and a non-superuser DB role with ownership of that database. Choose your own strong password.
2. Copy `.env.example` to `.env` and configure `DATABASE_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `CORS_ORIGIN`, and `PUBLIC_BASE_URL`. Use a unique admin passphrase of at least 16 characters. Never commit `.env`.
3. From `backend/`, run:

```sh
npm install
npm run migrate
npm run seed
npm test
npm start
```

4. Open `http://localhost:3001/health`. Expected: `{ "ok": true, "database": "connected", ... }`.
5. Serve the `API_CONSOLE.html` file from the frontend's origin (`http://localhost:8000`), then log in with the seeded admin credentials to exercise real PostgreSQL-backed dashboard and table APIs.

These steps are **instructions**, not a claim that the service has been deployed or run here. A live PostgreSQL server and npm modules were not available in the artifact build environment. The `tips.js` unit tests did run successfully.

## Key APIs

All paths are prefixed `/v1/`, except `/health`.

- `POST /auth/login` body `{ "email": "...", "password":"..." }` -> bearer token.
- `POST /auth/register-customer` body `{ "email":"...", "password":"...", "name":"...", "phone":"...", "seatPreference":"Window" }`.
- `GET /tables` (staff) -> UUID table IDs and current sessions.
- `GET /tables/:id/links` (admin) -> **stable** URLs; not access tokens.
- `POST /tables/:id/sessions` (admin) body `{ "billCents":32000,"firstResponseMinutes":2 }` -> session UUID.
- `POST /shifts` (admin) body `{ "waiterId":"UUID", "startsAt":"ISO timestamp", "endsAt":"ISO timestamp" }`.
- `POST /staff-access/activate` (logged-in waiter on active shift) body `{ "tableCode":"T1" }` -> grant with server-side **15-minute expiry**. The staff URL stays unchanged.
- `POST /dining-sessions/:id/service-logs` body `{ "duties":[1,3,4] }` -> checks grant expiry and active session.
- `GET /dining-sessions/:id/tip-quote` -> recommendation and reasons.
- `POST /dining-sessions/:id/checkout` (customer) body `{ "tipCents":3800,"allocationRule":"equal" }` with unique `Idempotency-Key` header -> **simulated** transaction, allocations and loyalty points, closes table.
- `POST /dining-sessions/:id/reviews` -> `{ "stars":5, "tags":["Friendly"],"comment":"Great" }` after checkout.
- Admin: `/admin/dashboard`, `/admin/transactions`, `/admin/settlements`, `/admin/reviews`, `/admin/audit-events`.
- Customer: `/reservations`, `/members/me`, `/disputes`.

Most routes require authorization header `Authorization: Bearer <token>`.

### Example use with curl

```sh
curl -X POST http://localhost:3001/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.test","password":"YOUR_SEEDED_PASSWORD"}'
```

Use the returned token for calls such as:

```sh
curl http://localhost:3001/v1/admin/dashboard -H 'Authorization: Bearer YOUR_TOKEN'
```

## Important scope and limitations

- The **three V5 sites use `fetch()` against this API**, with no LocalStorage business-data fallback. `API_CONSOLE.html` remains an optional API testing tool. Browser sign-in tokens are held in memory, so refresh needs a new login.
- Camera and financial checkout are simulated as requested. No real camera, NFC, bank or payment processor is connected.
- The fixed table URL does **not prove an employee is physically at a table**. This API requires an authenticated, active employee with an active shift before issuing a 15-minute grant, but does not solve the real-world physical-presence verification requirement.
- This is an implementable development backend, **not production hardened**. Before public deployment, add email/phone verification, login attempt throttling, comprehensive permission scoping for customer dining sessions, HTTPS, CSRF policy if converting to cookies, robust CORS, monitoring, secrets management, backups, data retention, security tests, and a real-time event channel.
- Customer session reads require a `customer_session_access` claim. However, **claiming a table by public code is not a secure physical-presence verification method**. Do not expose this service publicly until that flow and session ownership are hardened.
- All monetary amounts use integer cents. `32000` means NT$320.00. Display rounding can remain whole NT dollars.
- Server-side timestamps control grant validity. A refresh does not extend a grant. Starting a new grant after expiry requires an active shift and an open table.
- The current seed creates tables and an admin only. Create a waiter using `/v1/staff`, then a shift using `/v1/shifts`. Customer registration is self-service for this single-restaurant development environment.
- The migration is suitable for a **fresh database**, not a migration from earlier V3 schema; the previous `DATABASE_SCHEMA.sql` was a design proposal rather than a deployed database.

## Architecture

`Admin / Waiter / Customer → HTTPS Express REST API → PostgreSQL`

Transactions involving checkout, points and staff access use a checked-out `pg` connection, `BEGIN`, `COMMIT` or `ROLLBACK`; SQL uses parameter placeholders. Audit rows are persisted with mutations when supported.

Sources: https://node-postgres.com/features/transactions , https://node-postgres.com/features/queries , https://expressjs.com/en/guide/error-handling/ .

## V5 additions

- `GET /v1/customer/table/:code` and `POST /v1/customer/table/:code/claim` provide demonstrator table check-in.
- `GET /v1/customer/review-pending` restores pending post-checkout review.
- `/v1/waiter/earnings`, `/v1/waiter/service-logs`, `/v1/admin/service-logs`, `/v1/admin/allocations`, `GET /v1/admin/settlements`, `/v1/shifts` support the connected frontend.
- Both the three HTML websites and backend now use PostgreSQL as the authority when configured and running.
