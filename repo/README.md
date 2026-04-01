# LeaseOps Inventory & Billing Management Suite

Offline-first rental operations suite for inventory traceability, customer orders, billing, payments, operations enablement, and governance.

## How to Run

Prerequisites:

- Node.js 22+
- pnpm 10+
- Docker + Docker Compose

Start the full stack:

```sh
docker compose up --build -d
```

Open the app:

- Frontend: `http://127.0.0.1:8080`
- Backend health: `http://127.0.0.1:3000/api/v1/health`

Stop the stack:

```sh
docker compose down
```


## How to Test

Main test entrypoint:

```sh
./run_tests.sh
```

Common modes:

```sh
./run_tests.sh unit
./run_tests.sh api
./run_tests.sh all
pnpm build
```

What they do:

- `unit`: shared/backend/frontend typechecks plus unit, service, and component tests
- `api`: Docker runtime plus Playwright API and end-to-end verification
- `all`: typecheck, unit tests, build, and Playwright verification
- `pnpm build`: production build for backend and frontend

Test locations:

- Backend tests: `backend/test`
- Frontend tests: `frontend/src/**/*.test.ts`
- Browser and API flows: `e2e/`
- Repo-local test notes: `unit_tests/README.md`, `api_tests/README.md`

Install dependencies:

```sh
pnpm install
```

Run outside Docker if needed:

```sh
pnpm dev:backend
pnpm dev:frontend
pnpm db:migrate
pnpm db:seed
```


## Environment Variables

No `.env` files are required.

`docker compose up` and `docker compose down` work without exporting variables first. The Compose file provides defaults. Override values only when needed.

Default Docker Compose values:

```sh
NODE_ENV=production
PORT=3000
APP_NAME='LeaseOps Inventory & Billing Management Suite'
APP_VERSION=0.1.0
DB_HOST=mysql
DB_PORT=3306
DB_USER=leaseops
DB_PASSWORD=leaseops
DB_ROOT_PASSWORD=leaseopsroot
DB_NAME=leaseops
APP_JWT_SECRET='leaseops-jwt-secret'
TOTP_ISSUER='LeaseOps Local'
BOOTSTRAP_ADMIN_USERNAME=admin
BOOTSTRAP_ADMIN_PASSWORD='StrongPassword123!'
BOOTSTRAP_ADMIN_DISPLAY_NAME='Admin User'
BOOTSTRAP_ADMIN_EMAIL='admin@leaseops.local'
FIELD_ENCRYPTION_KEY='leaseops-field-key'
```

Example override before startup:

```sh
export DB_NAME=leaseops_dev
export APP_JWT_SECRET='my-local-secret'
docker compose up --build -d
```

## Structure and Content

Repository layout:

- `backend/`: Koa + TypeScript API, business logic, migrations, seed scripts, worker jobs
- `frontend/`: Vue 3 + Pinia desktop UI
- `shared/`: shared TypeScript types and module metadata
- `e2e/`: Playwright browser and live API verification
- `scripts/`: helper scripts such as DB backup and restore
- `unit_tests/`: repo-local notes for unit/service/component testing
- `api_tests/`: repo-local notes for API/browser testing

Primary backend domains:

- Auth and admin session management
- Inventory ledger movement, scan resolution, snapshots, point-in-time balance
- Orders, fulfillment, cancellation, reschedule, refund, privacy-reveal logging
- Billing schedules, generated bills, invoices, penalties, waivers
- Payments, offline posting, WeChat statement import, reconciliation
- Operations targeting, announcements, campaigns, training, profile completeness
- Governance flags, experiments, monitoring, audit logs, data cleansing

Primary frontend routes:

- `/dashboard`
- `/account`
- `/admin`
- `/inventory`
- `/orders`
- `/billing`
- `/operations`
- `/governance`
- `/forbidden`

Implemented workspaces:

- Administrator
- Warehouse Operations
- Customer Service
- Billing and Funds
- Operations Enablement
- Audit and Monitoring

Key runtime rules:

- State-changing API requests require auth, CSRF, and request signing
- Frontend workspaces are backend-backed, not demo-only surfaces
- Route guards enforce auth and role/permission metadata before rendering
- Session changes clear domain stores before the next authenticated view renders

Useful scripts:

- `scripts/backup-db.sh`
- `scripts/restore-db.sh <backup.sql>`
