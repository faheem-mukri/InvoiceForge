# Changelog

All notable changes to **InvoiceForge** are documented in this file.

## [2.1.0] - 2026-12-04

### Added
- **Recurring Invoices (`/recurring`):** Weekly, monthly, and quarterly automated billing schedules with UTC month-end clamping, optional auto-emailing, pause/resume controls, and `npm run recurring` CLI runner.
- **Multi-Gateway Owner Checkouts:** Owner-initiated hosted checkout sessions on sent/overdue invoices for Stripe, Razorpay, and PayPal (`POST /payments/razorpay/checkout`, `POST /payments/paypal/checkout`).
- **Automated Reminders:** Scheduled due-date & overdue email reminder job (`npm run reminders`) for opt-in accounts (`notify_reminders`) with a 7-day `audit_log` cooldown.
- **Versioned SQL Migrations:** Numbered migration runner (`npm run db:migrate`) tracked in `schema_migrations`.
- **Brand Accent Color & Onboarding Logo Upload:** Customizable `brand_color` (`#RRGGBB`) rendered across `InvoicePreview` and PDFKit output, plus inline logo upload during onboarding Step 2.
- **CSV Bulk Import:** Shared RFC-4180 CSV importer modal across `/clients` and `/products`.
- **Deployment & Testing Tooling:** `render.yaml` Blueprint (API, BullMQ worker, daily cron, PostgreSQL, Redis), `Content-Security-Policy` headers in `next.config.mjs`, frontend `node --test` suite, and Playwright smoke spec.

### Changed
- Redesigned public landing page (`/`) around the live `InvoicePreview` component, enriched JSON-LD (`SoftwareApplication` + `FAQPage`) and `robots.txt` directives.
- Improved `/invoices/new` and `/guest` UX with due-date term chips (`Same day`, `Net 7`, `Net 15`, `Net 30`), one-step *Save & Email Client*, and live side-by-side preview in `/guest`.
- Split `InvoiceEditor.jsx` into `LineItemsSection.jsx` and `PricingSummaryPanel.jsx`, and resolved Radix scroll-containment behavior inside `DashboardShell`.

## [2.0.0] - 2026-12-01

### Added
- Isolated server-side `/ops` monitoring portal (`OPS_ADMIN_USERNAME`, `OPS_ADMIN_PASSWORD_HASH`, `OPS_ADMIN_SECRET`).
- Optional Redis (`ioredis`) + BullMQ email worker (`src/worker.js`), shared rate-limiting store, and `/ready` dependency probe.
- Regional onboarding wizard (`WelcomeTour.jsx` & `SetupChecklist.jsx`) supporting INR/UPI QR/Razorpay and global USD/EUR/GBP presets.
- Radix UI dropdowns (`Select`, `DropdownMenu`), production Privacy Policy & Terms of Service, and signup legal consent enforcement.

### Removed
- Disabled public unauthenticated invoice endpoints (`/public/*` and `/pay/[invoiceId]`) and removed legacy in-app `/admin` role UI in favor of `/ops`.

## [1.0.0] - Initial Release

### Added
- Multi-user invoicing workspace with PostgreSQL persistence, PDFKit Unicode invoice export, Stripe Connect payments, client & product catalogs, analytics, Excel (`.xlsx`) exports, 2FA, and guest PDF builder.
