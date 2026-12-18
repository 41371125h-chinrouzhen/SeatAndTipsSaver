# SeatSaver × TIPS SAVER: V6 Private Staging Candidate

**Not deployed to a cloud host or publicly launched.** See `STAGING_DEPLOYMENT.md` for the managed PostgreSQL + Node staging blueprint and three-device verification checklist. Unrestricted production mode is intentionally disabled due to incomplete onsite verification security.

# SeatSaver × TIPS SAVER V5: Three Connected English Sites

This edition connects **Admin, Waiter, and Customer to a shared Node.js / PostgreSQL REST API**. The frontends no longer use LocalStorage for business data; reload and actions call the API via `fetch`.

## Project files

- `admin.html`: PostgreSQL-backed dashboard, table sessions, fixed links and QR, staff, shifts, finance, ratings, members, audit and disputes.
- `waiter.html`: Sign in, open fixed table URL, activate a **15-minute server-side access grant** (active shift necessary), submit duties, view tip quote and attributed tip settlements.
- `customer.html`: Register/sign in, reserve, claim a table in demo mode, view service and bill, choose a voluntary tip, simulated checkout, review and points.
- `app-api.js`: common API-connected UI (no LocalStorage access).
- `api-config.js`: API URL configuration. Default in development: current hostname port 3001.
- `backend/`: Express + PostgreSQL server code, SQL migration, seed data, unit tests.

## Local start

**Requirements:** Node.js 20+, PostgreSQL running, npm.

1. Create an empty PostgreSQL database named `seatsaver` with a database owner account, set its password, and copy `backend/.env.example` to `backend/.env`, updating `DATABASE_URL`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD` to real values. Do not commit your `.env`.
2. From the `backend` folder run:

```sh
npm install
npm run migrate
npm run seed
npm test
npm start
```

3. From the project root, in another shell, run:

```sh
python -m http.server 8000
```

4. Open `http://localhost:8000/admin.html` and log in using your seeded Admin credentials.
5. In Staff Management create a waiter (email/password), assign a shift covering the current time. In Table Management open a table, set a bill, and copy its fixed staff URL.
6. Open the staff URL in a different browser/tab, log in with that waiter account, click **Activate 15-Minute Access**, select duties and submit.
7. Open the Customer website, register a customer account, log in, open the table's QR URL, click **Check In to This Table (Demo)**, view services/tips, choose tip, simulate checkout, submit review.
8. Return to Admin and refresh to inspect Finance and Ratings, then simulate settlement. All resulting records are stored in PostgreSQL.

## Three-site behavior

- Staff links remain fixed: `waiter.html?table=T1`. Access is a separate server record, bound to waiter, dining session and expires 15 minutes after activation; reload never extends it.
- Customer links encode the table. Camera and checkout are **simulated**.
- Cross-device data is stored in PostgreSQL. The UI refreshes from the API and polls approximately every 12 seconds except while editing form inputs.
- No NFC integration.
- All UI text is English.

## Security / testing scope

- **Development prototype. Not safe to deploy on the public internet.** QR check-in is based on a public table code; it is not proof that a customer is physically in the restaurant. Implement venue-verified check-in, stronger auth/authorization, session takeover protections and security review before production.
- The login access token is held in the current page's JavaScript memory, not LocalStorage, so refreshing requires signing in again.
- A customer may only read a dining session that they have claimed; however, demo claim still accepts a public table code and needs hardening.
- Admin/waiter/customer data access is restaurant-scoped. No physical camera or payment processing exists.
- Tests include tip calculation, credential helpers and UI rendering against stub data. A live PostgreSQL server and npm dependencies were unavailable in the packaging environment, so **PostgreSQL migrations and full cross-device integration have not been executed here**.
- For HTTPS deployment set `PUBLIC_BASE_URL`, `CORS_ORIGIN`, and `api-config.js` to your actual URLs. The default `localhost` example is local-only.
- More API detail: `backend/README.md`; PostgreSQL schema: `backend/schema.sql`.
