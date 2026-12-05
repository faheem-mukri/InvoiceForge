import Link from 'next/link';
import LegalShell, { LegalSection, LegalList } from '@/components/layout/LegalShell';

export const metadata = {
  title: 'Privacy Policy — InvoiceForge',
  description:
    'How InvoiceForge collects, processes, encrypts, retains, and protects your account, invoice, and payment configuration data.',
  alternates: { canonical: '/privacy' },
  openGraph: {
    title: 'Privacy Policy — InvoiceForge',
    description:
      'Learn how InvoiceForge collects, encrypts, processes, and protects account, invoice, and payment data.',
    url: '/privacy',
    type: 'article',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'InvoiceForge Privacy Policy' }],
  },
};

const UPDATED = 'December 1, 2026';

const SECTIONS = [
  { id: 'overview', label: 'Scope & Roles' },
  { id: 'collection', label: 'Information We Collect' },
  { id: 'not-collected', label: 'Data We Never Collect' },
  { id: 'use-and-legal', label: 'How & Why We Process Data' },
  { id: 'processors', label: 'Payment & Email Processors' },
  { id: 'cookies', label: 'Cookies & Local Storage' },
  { id: 'security', label: 'Security & Encryption Controls' },
  { id: 'retention', label: 'Retention & Account Deletion' },
  { id: 'rights', label: 'Your Privacy Rights' },
  { id: 'contact', label: 'International Transfers & Contact' },
];

export default function PrivacyPage() {
  return (
    <LegalShell
      title="Privacy Policy"
      subtitle="Clear disclosures about the data InvoiceForge collects, how payment credentials and invoices are protected, and the controls you hold over your records."
      updated={UPDATED}
      activePage="privacy"
      sections={SECTIONS}
    >
      <LegalSection id="overview" title="1. Scope & Data Roles">
        <p>
          InvoiceForge (&quot;InvoiceForge&quot;, &quot;we&quot;, &quot;our&quot;, or &quot;us&quot;)
          provides web-based invoicing, private PDF generation, email delivery, and financial
          reporting software for freelancers and businesses. This Privacy Policy applies to our web
          application, authenticated workspace, and account-free Quick Invoice PDF tool.
        </p>
        <p>
          For your account registration, billing preferences, and usage logs, InvoiceForge acts as a
          data controller. When you enter client names, addresses, email addresses, or invoice line
          items into your workspace, you act as the controller of your clients&apos; personal data and
          InvoiceForge processes that data solely to deliver the invoicing and payment features you
          request.
        </p>
      </LegalSection>

      <LegalSection id="collection" title="2. Information We Collect">
        <p>We collect only the information needed to operate and secure your workspace:</p>
        <LegalList
          items={[
            'Account & authentication records: your first and last name, email address, bcrypt-hashed password (when using local authentication), optional Google Sign-In identifier, optional two-factor authentication (TOTP) settings, session revocation counters, and timestamps such as last sign-in.',
            'Business profile & branding: your business name, tax identifiers (e.g. GSTIN, VAT, or tax ID), business contact email/phone, address, default tax/payment terms, and uploaded company logo image.',
            'Invoices, clients & catalog data: client names, companies, email addresses, phone numbers, billing and shipping addresses, line-item descriptions, prices, tax rates, discounts, notes, and invoice payment/delivery statuses.',
            'Payment gateway & payout configuration: bank transfer or IBAN/routing details, UPI IDs, custom payment URLs, Stripe Connect account IDs, and API credentials you connect for Stripe, Razorpay, PayPal, or Wise.',
            'Operational & audit telemetry: server request IDs, IP addresses used for rate-limiting and abuse protection, security audit logs (invoice, client, payment, and user role actions), and redacted error diagnostics.',
          ]}
        />
        <p>
          <strong>Guest Quick Invoice Generator:</strong> When you generate a PDF at{' '}
          <Link href="/guest" className="text-primary underline hover:opacity-80">
            /guest
          </Link>{' '}
          without signing in, the details you enter are used in memory strictly to render and stream
          the PDF response and are not persisted to our database.
        </p>
      </LegalSection>

      <LegalSection id="not-collected" title="3. Data We Never Collect or Sell">
        <p>
          InvoiceForge never sells, rents, or trades your personal information, client lists, or
          invoice history to advertisers or data brokers. We do not display third-party advertising
          or inject third-party ad trackers.
        </p>
        <p>
          <strong>We never collect, view, or store raw payment card numbers, CVV codes, bank
          account passwords, or customer wallet credentials.</strong> When a payment is initiated
          through a connected processor (Stripe, Razorpay, PayPal, or your customer&apos;s UPI
          application), card and wallet details are entered directly into the hosted processor&apos;s
          environment.
        </p>
      </LegalSection>

      <LegalSection id="use-and-legal" title="4. How & Why We Process Data">
        <p>We process personal data under clear, limited purposes:</p>
        <LegalList
          items={[
            'Contract & service delivery: authenticating sessions, generating branded PDF invoices, emailing invoices and paid receipts to recipients you choose, hosting public invoice payment links, and producing multi-sheet Excel/CSV analytics exports.',
            'Security & fraud prevention (legitimate interest): enforcing rate limits, verifying webhook signatures, maintaining audit trails, and preventing unauthorized cross-account access.',
            'User preferences & consent: sending optional payment notifications or reminder alerts configured in your Account Settings, which you may disable at any time.',
            'Legal compliance: maintaining transaction audit records or responding to valid legal requests where required by applicable law.',
          ]}
        />
      </LegalSection>

      <LegalSection id="processors" title="5. Third-Party Payment & Email Sub-Processors">
        <p>
          To deliver core product capabilities, limited data is transmitted to infrastructure and
          integration partners only as necessary to perform the requested action:
        </p>
        <LegalList
          items={[
            'Cloud hosting & database providers: application servers, managed PostgreSQL storage, and optional Redis queue workers used to execute requests and asynchronously deliver queued invoice emails.',
            'Payment processors you connect: Stripe, Razorpay, PayPal, and Wise process checkout sessions, payment links, and webhook confirmations under their own privacy policies and PCI-DSS compliance programs.',
            'Transactional email providers: configured email relay services (such as Brevo, Resend, or SMTP relays) transmit invoice PDFs, payment receipts, and password-reset links on your behalf.',
            'Google Identity Services (optional): used only if you choose "Sign in with Google" to verify your identity token.',
            'Currency exchange-rate feeds: public currency rates may be fetched to normalize multi-currency dashboard totals without transmitting any personal or client data.',
          ]}
        />
      </LegalSection>

      <LegalSection id="cookies" title="6. Cookies & Local Storage">
        <LegalList
          items={[
            'Strictly necessary authentication cookies: we issue httpOnly, SameSite-protected cookies (access_token and refresh_token for workspace sessions, or ops_admin_token for isolated operations staff) so JavaScript cannot read session tokens.',
            'UI preferences: local browser storage is used solely to remember your light/dark appearance setting and onboarding tour dismissal.',
            'Zero cross-site ad tracking: we do not set advertising, behavioral retargeting, or third-party analytics tracking cookies.',
          ]}
        />
      </LegalSection>

      <LegalSection id="security" title="7. Security & Encryption Controls">
        <p>
          We apply layered technical safeguards across our backend, database, and frontend:
        </p>
        <LegalList
          items={[
            'Transport encryption: HTTPS/TLS is enforced in production with Strict-Transport-Security and httpOnly + Secure cookie flags.',
            'Password & secret protection: account passwords are salted and hashed with bcrypt. Sensitive third-party gateway credentials (such as Razorpay key secrets, PayPal client secrets, and Wise API tokens) and TOTP two-factor secrets are encrypted at rest using AES-256-GCM authenticated encryption.',
            'Tenant isolation & webhook verification: database queries scope records strictly by authenticated user ID; Stripe, Razorpay, and PayPal webhooks verify cryptographic signatures against raw request bodies.',
            'Structured log redaction: application logs automatically redact passwords, bearer tokens, cookies, API keys, and encrypted ciphertexts.',
          ]}
        />
      </LegalSection>

      <LegalSection id="retention" title="8. Data Retention & Account Deletion">
        <p>
          We retain your business profile, client directory, invoices, and payment history while your
          account remains active. You may delete your account at any time from Settings.
        </p>
        <p>
          When you initiate account deletion, your account enters a scheduled deletion state (allowing
          you to cancel and restore access by signing back in within the grace period). Once finalized,
          your user record, business profile, clients, products, invoices, and stored payment settings
          are permanently removed from the active database. Security audit records retained for
          platform integrity are dissociated (`user_id` set to null).
        </p>
      </LegalSection>

      <LegalSection id="rights" title="9. Your Privacy Rights">
        <p>
          Depending on your jurisdiction (including the GDPR, UK GDPR, CCPA/CPRA, and India DPDP Act),
          you may exercise the following controls:
        </p>
        <LegalList
          items={[
            'Access & portability: view your invoices, client lists, and financial analytics directly or export reports in .xlsx / CSV and PDF formats.',
            'Correction: update profile, business tax identifiers, client records, and notification preferences anytime in Settings.',
            'Deletion & withdrawal of consent: revoke optional email notifications, disable two-factor authentication, or delete your account directly from Settings.',
          ]}
        />
      </LegalSection>

      <LegalSection id="contact" title="10. Children&apos;s Privacy, Transfers & Contact">
        <p>
          InvoiceForge is designed for business and professional use and is not directed at
          individuals under 18 years of age. We do not knowingly collect data from minors. Data may be
          processed in the region where our hosting infrastructure or your selected payment/email
          processors operate, subject to appropriate contractual and technical safeguards.
        </p>
        <p>
          We may update this Privacy Policy as our platform evolves and will revise the effective date
          above when material changes occur. For privacy inquiries, data access requests, or security
          disclosures, contact us at{' '}
          <a href="mailto:privacy@invoiceforge.app" className="text-primary underline hover:opacity-80">
            privacy@invoiceforge.app
          </a>
          .
        </p>
      </LegalSection>
    </LegalShell>
  );
}
