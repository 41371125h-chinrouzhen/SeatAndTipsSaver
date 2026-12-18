# V5 PostgreSQL Frontend Integration (Implemented)

The three English HTML sites now load `app-api.js` and `api-config.js`. The old LocalStorage application was removed. These are active `fetch` requests to the API running under `backend/src/server.js`, not an architecture-only specification.

## Admin

- On login, requests `GET /v1/admin/dashboard`, `/v1/tables`, `/v1/staff`, `/v1/shifts`, `/v1/admin/service-logs`, `/v1/admin/transactions`, `/v1/admin/allocations`, `/v1/admin/settlements`, `/v1/admin/reviews`, `/v1/admin/members`, `/v1/reservations`, `/v1/disputes` and `/v1/admin/audit-events`.
- The fixed table URLs now come from `GET /v1/tables/{tableUUID}/links`. QR code is generated locally from the returned customer URL.
- Staff creation and shift assignment use POST; table open, edit, and close use POST / PATCH; revoke and audit functions call the server.

## Waiter

- Account must be provisioned by Admin; active shift is required for `POST /v1/staff-access/activate`.
- Uses `GET /v1/tables`, `/v1/staff-access/current`, `/v1/waiter/earnings`, `/v1/waiter/service-logs`, and session service/tip APIs.
- Duties are sent server-side as integers 1–9 and checked by the access grant's 15-minute server expiry.

## Customer

- Account registration and login, `GET /v1/members/me`, reservation GET/POST, check-in via table code (demo only and **not location-safe**), scoped finding of bill, tip and service log.
- `POST /v1/dining-sessions/{id}/checkout` stores a simulated transaction with idempotency key; `POST /v1/dining-sessions/{id}/reviews` stores a post-checkout review; `/v1/customer/review-pending` allows recovery after page refresh/login.

## Development glossary

- API money uses **integer TWD cents**. Frontend converts NT$ to cents for writes.
- Database uses separate UUID `table.id` and public table code `T1`. The static URL uses `T1`, and Admin mutations use UUID.
- Live status refresh is **polling** about every 12 seconds, not WebSocket/SSE.
- Login bearer token stays in page **memory only**. Browser refresh requires login again; no LocalStorage credentials.
- User interface is English. Webcam and payments remain simulated. NFC remains removed.

## Important TODO before production

1. Replace public-code customer claim with onsite check-in proof and enforce member/dining-session ownership.
2. Place authenticated session tokens in secure cookies with CSRF strategy; add rate limiting, monitoring, HTTPS, automated integration and load tests.
3. Add actual dining arrival and table reservation assignment rules, database migration versioning, transactions reconciliation and reliable real-time event push.

## Run and verify

Follow `../README.md` for PostgreSQL, migrations, seed, backend and frontend serving. Use separate browser sessions for Admin / Waiter / Customer. Backend SQL integration could not be exercised in the artifact environment: no local PostgreSQL server was available.
