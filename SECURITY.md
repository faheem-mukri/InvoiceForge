# Security Policy

## Supported Versions

Only the latest deployment from the `main` branch receives security updates and patches.

## Reporting a Vulnerability

If you discover a security vulnerability in **InvoiceForge**, please **do not open a public GitHub issue**.

Instead, report it privately through GitHub's **Private Vulnerability Reporting** ("Security" → "Advisories" → "Report a vulnerability") or contact the repository owner directly with:

- A clear description of the vulnerability and its potential impact
- Step-by-step reproduction instructions or a minimal proof of concept
- Affected endpoints, components, or environment configuration

### Response Expectations

- **Acknowledgment:** Within 48 hours of receipt
- **Triage & Fix Plan:** Within 5 business days for confirmed issues
- **Disclosure:** Please allow reasonable time for remediation before any public disclosure

## Core Security Controls

- **Authentication & Sessions:** Password hashing with `bcrypt`, `HttpOnly` cookie sessions (`access_token` + rotating `refresh_token`), optional TOTP two-factor authentication, and Google OAuth ID-token verification.
- **Data Protection:** Gateway credentials and 2FA secrets encrypted at rest using AES-256-GCM (`ENCRYPTION_KEY`); strict ownership scoping on every tenant query.
- **Invoice Privacy:** Stored invoices remain authenticated to their owning workspace; no unauthenticated public invoice URLs are exposed.
- **Operational Isolation:** Platform monitoring (`/ops`) is isolated from regular customer authentication (`OPS_ADMIN_*`).
- **Transport & Browser Hardening:** `helmet`, strict CORS origin checks, `Content-Security-Policy`, raw-body webhook signature verification, and bounded Redis/in-memory rate limiting.
