<div align="center">

# InvoiceForge

**Private, multi-currency invoicing, PDF generation, recurring billing, and payment tracking for freelancers and small teams.**

![Status](https://img.shields.io/badge/status-public%20beta%20(v2.1)-2563eb?style=flat-square)
![Node](https://img.shields.io/badge/node-%3E%3D20.0-339933?style=flat-square&logo=node.js&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-404d59?style=flat-square)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14%2B-336791?style=flat-square&logo=postgresql&logoColor=white)
![License](https://img.shields.io/badge/license-All%20Rights%20Reserved-b91c1c?style=flat-square)

[Architecture](#architecture) · [Capabilities](#core-capabilities) · [Quick Start](#local-development-setup) · [Configuration](#environment-variables) · [Deployment](#deployment--scheduled-maintenance) · [Security](./SECURITY.md) · [Changelog](./CHANGELOG.md)

</div>

---

Each workspace manages its own client directory, product catalog, branding (`logo` + PDF accent color), tax rules, and payout channels—supporting **Stripe**, **Razorpay**, **PayPal Business**, **Wise**, **UPI QR codes**, **Bank Transfer**, **Cheque**, and **Cash**.

> [!NOTE]
> Test suite conventions and PostgreSQL test database setup are documented in [`backend/TESTING.md`](./backend/TESTING.md).

---

## Architecture

```mermaid
flowchart LR
  Browser["Browser (Next.js 16 + Radix UI)"] -->|"/api/* same-origin proxy + CSP"| API["Express 5 API (backend/src)"]
  API --> DB[("PostgreSQL 14+\n(schema_migrations)")]
  API -->|"Optional REDIS_URL"| Redis[("Redis + BullMQ")]
  Redis --> Worker["Background Worker\n(src/worker.js)"]
  API --> PDF["PDFKit Engine\n(Unicode + UPI QR)"]
  API --> Gateways["Stripe · Razorpay · PayPal · Wise"]
  Worker --> Mail["Brevo / Resend / SMTP"]
  Cron["Daily Cron\n(reminders · recurring · markOverdue · purge)"] --> DB
  Cron --> Mail
```

---

## Core Capabilities

- **Invoicing & Live PDF Preview** — Product and service invoices with itemized line items, percentage/fixed discounts, GST/VAT/Sales/Custom taxes, shipping & handling, due-date term presets, and one-click *Save & Email Client*. All monetary math uses integer minor units (cents/paise).
- **Unicode PDF Engine** — Server-rendered PDFs via PDFKit with embedded NotoSans (`₹`, `€`, `£`, `$`, `¥`), custom business logo, configurable `brand_color` header accent, and embedded scannable **UPI QR codes**.
- **Recurring Billing & Auto-Reminders** — Schedule weekly, monthly, or quarterly retainers (`/recurring`) with optional automatic PDF emailing, plus opt-in due-date and overdue email reminders (`npm run reminders`) guarded by a 7-day cooldown.
- **Multi-Gateway Payment Channels** — Connect your own Stripe, Razorpay, PayPal Business, or Wise credentials (secrets encrypted at rest with AES-256-GCM), trigger owner-initiated checkout sessions on sent invoices, and settle automatically via verified webhooks.
- **Clients, Catalog & CSV Bulk Import** — Reusable client and product/service directories with RFC-4180 CSV bulk import modals and single-click catalog insertion inside the invoice editor.
- **Analytics & Accounting Exports** — Revenue billed vs. collected across normalized currencies, overdue aging, top clients, and one-click 4-sheet **Excel (`.xlsx`)** and **CSV** exports.
- **Guest PDF Generator** — Account-free `/guest` builder with live preview for generating one-off PDFs without persisting data.
- **Authentication & Isolated `/ops` Monitor** — Email/password + mandatory legal consent, Google Sign-In, `HttpOnly` JWT access/refresh cookie rotation, optional TOTP 2FA, 30-day soft account recovery, and a dedicated server-side `/ops` monitor backed by env credentials.
- **Production Infrastructure** — Versioned PostgreSQL migrations (`db:migrate`), optional Redis + BullMQ background email worker (`src/worker.js`) and distributed rate limiting, `/health` & `/ready` probes, Content Security Policy headers, and a full `render.yaml` Blueprint.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 16 (App Router) · React 19 · Tailwind CSS · Radix UI (`@radix-ui/*`) · Lucide Icons |
| **Backend** | Node.js 20+ · Express 5 · PostgreSQL (`pg`) · PDFKit · ExcelJS · QRCode · `otplib` · `helmet` |
| **Queues & Cache** | Redis (`ioredis`) · BullMQ *(optional; gracefully falls back in-process when `REDIS_URL` is unset)* |
| **Payments** | Stripe Connect · Razorpay · PayPal Business · Wise · UPI QR |
| **Testing & CI** | Vitest · Supertest · Node `node:test` · ESLint · Playwright smoke config · GitHub Actions |

---

## Project Structure

```text
InvoiceForge/
├── backend/
│   ├── db/
│   │   ├── schema.sql               # Authoritative declarative PostgreSQL schema
│   │   └── migrations/              # Versioned SQL migrations (001_..., 002_...)
│   ├── scripts/                     # migrate.js, sendReminders.js, processRecurring.js, markOverdue.js, purge.js, setupOpsAdmin.js
│   ├── tests/                       # Vitest unit & Postgres integration suites → TESTING.md
│   └── src/
│       ├── config/                  # CORS, cookies, environment helpers
│       ├── controllers/             # Request validation & response formatting
│       ├── middleware/              # Auth, isolated ops auth, request context, rate limiting
│       ├── payments/                # Stripe, Razorpay, PayPal, Wise integrations
│       ├── pdf/                     # PDFKit renderer + UPI QR generator
│       ├── queues/                  # BullMQ email & payment notification queues
│       ├── routes/                  # Modular REST routers
│       ├── services/                # Transactional business logic + Redis client
│       └── utils/                   # Pricing, encryption, validation, audit, logger, FX rates
├── frontend/
│   ├── e2e/                         # Playwright smoke tests
│   ├── tests/                       # Node unit tests (csvImport, pricing)
│   └── src/
│       ├── app/                     # App Router pages ((auth), (dashboard), guest, ops, legal, landing)
│       ├── components/              # UI primitives, invoice editor/preview, onboarding tour, charts
│       ├── context/                 # Auth, Theme, and Toast providers
│       └── lib/                     # API client, formatting, pricing, regions, CSV parser
├── .github/
│   ├── ISSUE_TEMPLATE/              # Bug report & feature request templates
│   ├── PULL_REQUEST_TEMPLATE.md     # Standard PR verification checklist
│   └── workflows/ci.yml             # Frontend + Backend (Postgres 16) CI pipeline
├── CHANGELOG.md                     # Versioned release notes
├── LICENSE                          # Proprietary / All Rights Reserved notice
├── SECURITY.md                      # Vulnerability disclosure & security controls
└── render.yaml                      # Render Blueprint (API + BullMQ Worker + Daily Cron + Postgres + Redis)
```

---

## Local Development Setup

### Prerequisites
- **Node.js 20+** and **npm**
- **PostgreSQL 14+**
- *(Optional)* **Redis 7+** (only needed if testing BullMQ background queues locally)

### 1. Provision PostgreSQL

```bash
createdb invoiceforge
psql -d invoiceforge -v ON_ERROR_STOP=1 -f backend/db/schema.sql
```

### 2. Configure & Start Backend

```bash
cd backend
npm install
cp .env.example .env
npm run db:migrate     # Applies and tracks versioned SQL migrations
npm run dev            # http://localhost:4000
```

*(Optional)* If `REDIS_URL` is configured in `backend/.env`, run the BullMQ worker in a second terminal:

```bash
npm --prefix backend run worker
```

### 3. Configure & Start Frontend

```bash
cd frontend
npm install
# Create frontend/.env.local (see Environment Variables below)
npm run dev            # http://localhost:3000
```

---

## Environment Variables

<details>
<summary><strong>Backend (<code>backend/.env</code>)</strong> — see <code>backend/.env.example</code> for full annotations</summary>

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string (`DATABASE_SSL=true` in production) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Distinct secrets for access (`15m`) & refresh (`7d`) token rotation |
| `ENCRYPTION_KEY` | 32-byte hex key (64 hex chars) for AES-256-GCM encryption of 2FA & gateway secrets |
| `FRONTEND_URL`, `API_URL` | CORS origin, checkout redirects, and server base URL |
| `COOKIE_SAMESITE`, `COOKIE_SECURE`, `COOKIE_DOMAIN` | Cookie configuration across same-site and cross-site deployments |
| `BREVO_API_KEY` / `RESEND_API_KEY` | Production HTTP email APIs (**preferred** where outbound SMTP ports are blocked) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | SMTP transport for local development |
| `EMAIL_FROM` | Verified sender address (`InvoiceForge <invoices@yourdomain.com>`) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe API + Connect webhook verification |
| `GOOGLE_CLIENT_ID` | Google Sign-In OAuth ID token verification |
| `OPS_ADMIN_USERNAME`, `OPS_ADMIN_PASSWORD_HASH`, `OPS_ADMIN_SECRET` | Isolated `/ops` monitoring credentials (`npm --prefix backend run ops:hash`) |
| `REDIS_URL` | *(Optional)* Enables BullMQ email queues, distributed rate limits, and shared FX cache |

Generate cryptographically strong secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

</details>

<details>
<summary><strong>Frontend (<code>frontend/.env.local</code>)</strong></summary>

| Variable | Purpose |
| --- | --- |
| `BACKEND_URL` | Server-side target for the `/api/:path*` proxy rewrite (default `http://localhost:4000`) |
| `NEXT_PUBLIC_SITE_URL` | Canonical public origin for SEO metadata, `sitemap.xml`, `robots.txt`, and `/og.png` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Public Google Sign-In client ID (button hides automatically when unset) |
| `NEXT_PUBLIC_API_URL` | Optional direct API URL (leave unset in production to keep auth cookies first-party via `/api`) |

</details>

---

## Available Scripts

<details>
<summary><strong>Backend & Frontend npm scripts</strong></summary>

### Backend (`backend/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start API with `nodemon` (`src/index.js`) |
| `npm start` | Start API in production (`node src/index.js`) |
| `npm run worker` | Start BullMQ background email worker (`node src/worker.js`) |
| `npm run db:migrate` | Run idempotent SQL migrations from `backend/db/migrations/` |
| `npm run ops:hash` | Generate a bcrypt hash for `OPS_ADMIN_PASSWORD_HASH` |
| `npm run reminders` | Dispatch scheduled due-date & overdue email reminders |
| `npm run recurring` | Generate due weekly/monthly/quarterly recurring invoices |
| `npm run lint:syntax` | Syntax-check all JS files under `backend/src` |
| `npm run test:unit` | Run DB-free unit tests (Vitest) |
| `npm test` | Run full Vitest suite including PostgreSQL integration tests |
| `npm run test:coverage` | Run tests with `v8` coverage thresholds |

### Frontend (`frontend/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build optimized production bundle |
| `npm start` | Serve production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run frontend unit tests via `node --test` |

</details>

---

## API Surface Overview

<details>
<summary><strong>REST route groups mounted in <code>backend/src/app.js</code></strong></summary>

| Route Prefix | Responsibility |
| --- | --- |
| `/auth` | Signup, login, refresh rotation, logout, 2FA, Google Sign-In, password reset, soft account deletion |
| `/users` | Profile updates & notification preferences (`notify_on_paid`, `notify_reminders`) |
| `/business` | Business identity, base64 logo storage, `brand_color`, numbering prefix, regional defaults |
| `/payment-settings` | Payment channels, Stripe Connect, Razorpay, PayPal Business, Wise, Bank, UPI QR |
| `/clients` | Client directory CRUD |
| `/products` | Reusable product/service catalog CRUD |
| `/invoices` | Draft/edit/send/resend/remind/duplicate/mark-paid/archive/cancel CRUD & PDF export |
| `/recurring` | Recurring invoice schedules CRUD & manual due execution |
| `/payments` | Payment records & owner-initiated Stripe, Razorpay, and PayPal checkout sessions |
| `/dashboard`, `/analytics` | Multi-currency metrics & 4-sheet Excel (`.xlsx`) / CSV exports |
| `/guest` | Account-free stateless PDF generation |
| `/webhooks` | Raw-body signature-verified payment webhooks (mounted before `express.json()`) |
| `/ops` | Server-side operational monitoring (user counts, invoice stats, audit log, queue health) |
| `/health`, `/ready` | Liveness & PostgreSQL/Redis readiness probes |

</details>

---

## Deployment & Scheduled Maintenance

Deploy the backend stack using [`render.yaml`](./render.yaml) (API web service, BullMQ worker, daily cron job, PostgreSQL, and Redis) and host `frontend/` on Vercel with `BACKEND_URL` pointing to your Render API URL.

Daily maintenance scripts (`backend/scripts/`):
- `npm run reminders` — due-date & overdue reminder emails (7-day `audit_log` cooldown)
- `npm run recurring` — due recurring retainer generation
- `node scripts/markOverdue.js` — transition past-due `SENT` invoices to `OVERDUE`
- `node scripts/purge.js` — hard-delete accounts past the 30-day soft-deletion grace period

[`.github/workflows/ci.yml`](./.github/workflows/ci.yml) validates every push and pull request to `main` (`lint`, `test`, `build`, `lint:syntax`, `db:migrate`, Postgres integration suite + coverage, and live smoke test).

---

## Security & License

- **Security:** See [`SECURITY.md`](./SECURITY.md) for responsible disclosure guidelines and core security controls.
- **Changelog:** See [`CHANGELOG.md`](./CHANGELOG.md) for version history.
- **License:** **Proprietary — All Rights Reserved.** See [`LICENSE`](./LICENSE). No open-source license is granted; all rights to source code, commercial hosting, modification, and redistribution remain reserved by the copyright holder.
