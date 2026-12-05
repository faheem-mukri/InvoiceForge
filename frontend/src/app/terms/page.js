import Link from 'next/link';
import LegalShell, { LegalSection, LegalList } from '@/components/layout/LegalShell';

export const metadata = {
  title: 'Terms of Service — InvoiceForge',
  description:
    'Terms governing your use of the InvoiceForge invoicing software, private PDF delivery, payment gateway integrations, and financial reporting tools.',
  alternates: { canonical: '/terms' },
  openGraph: {
    title: 'Terms of Service — InvoiceForge',
    description: 'Terms and conditions governing use of InvoiceForge.',
    url: '/terms',
    type: 'article',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'InvoiceForge Terms of Service' }],
  },
};

const UPDATED = 'December 1, 2026';

const SECTIONS = [
  { id: 'acceptance', label: 'Acceptance & Eligibility' },
  { id: 'service', label: 'Scope of the Service' },
  { id: 'accounts', label: 'Account Security & Responsibilities' },
  { id: 'payments', label: 'Payments & Financial Disclaimers' },
  { id: 'ownership', label: 'Your Data & Intellectual Property' },
  { id: 'acceptable-use', label: 'Acceptable Use Policy' },
  { id: 'availability', label: 'Availability, Changes & Termination' },
  { id: 'disclaimers', label: 'Warranties & Limitation of Liability' },
  { id: 'general', label: 'Governing Law & Contact' },
];

export default function TermsPage() {
  return (
    <LegalShell
      title="Terms of Service"
      subtitle="The contractual terms governing your access to InvoiceForge, your responsibilities when issuing invoices and accepting customer payments, and service boundaries."
      updated={UPDATED}
      activePage="terms"
      sections={SECTIONS}
    >
      <LegalSection id="acceptance" title="1. Acceptance & Eligibility">
        <p>
          These Terms of Service (&quot;Terms&quot;) form a legally binding agreement between you (or
          the business entity you represent) and InvoiceForge governing your access to and use of the
          InvoiceForge web application, APIs, PDF generator, and related tools
          (collectively, the &quot;Service&quot;).
        </p>
        <p>
          By creating an account, checking the acceptance box during registration, or using the
          Service, you confirm that you are at least 18 years old, have the legal authority to enter
          into this agreement on behalf of yourself or your organization, and agree to our{' '}
          <Link href="/privacy" className="text-primary underline hover:opacity-80">
            Privacy Policy
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection id="service" title="2. Scope of the Service">
        <p>
          InvoiceForge provides software tools enabling freelancers and businesses to draft and
          manage invoices, generate PDF documents with optional UPI QR codes, deliver invoices and
          payment confirmations via email, offer customers a hosted payment portal, maintain client
          and catalog directories, and export analytics reports.
        </p>
        <p>
          We continuously refine the platform and may introduce, modify, or retire non-core features
          with reasonable care not to disrupt existing exported invoice records.
        </p>
      </LegalSection>

      <LegalSection id="accounts" title="3. Account Security & User Responsibilities">
        <LegalList
          items={[
            'Accurate information: you agree to provide accurate account, business, tax, and recipient contact information and to keep it current.',
            'Credential safeguarding: you are solely responsible for choosing a strong password, securing two-factor authentication (TOTP) recovery access, and safeguarding connected gateway API keys.',
            'Invoice & tax accuracy: you are solely responsible for verifying line-item pricing, currencies, tax classifications (GST, VAT, sales tax), legal disclosures, bank details, and UPI IDs published on your invoices.',
            'Unauthorized activity: you must notify us promptly if you suspect unauthorized access to your account or connected gateway credentials.',
          ]}
        />
      </LegalSection>

      <LegalSection id="payments" title="4. Payment Processing & Financial Disclaimers">
        <p>
          <strong>InvoiceForge is invoicing software—not a bank, payment institution, escrow agent,
          or money transmitter.</strong> We never take custody of your funds.
        </p>
        <LegalList
          items={[
            'Third-party gateways: online payments via Stripe, Razorpay, PayPal, or Wise are processed directly between you, your customer, and the selected provider, subject to that provider’s merchant terms, fees, payout schedules, and compliance checks.',
            'Direct transfers & UPI: where you configure bank wire/IBAN instructions, cheques, or UPI QR codes, settlement occurs outside InvoiceForge directly between your customer and your bank or UPI account.',
            'Disputes & chargebacks: you are solely responsible for resolving customer billing disputes, refunds, chargebacks, and goods/services fulfillment obligations arising from invoices you issue.',
          ]}
        />
      </LegalSection>

      <LegalSection id="ownership" title="5. Your Content & Intellectual Property">
        <p>
          <strong>You retain full ownership</strong> of all business logos, client directories,
          invoice data, PDFs, and Excel/CSV exports you create using InvoiceForge. You grant us only
          a limited, non-exclusive license to store, format, render as PDFs, and transmit your
          invoices and receipts solely as instructed by your actions in the Service.
        </p>
        <p>
          All rights, title, and interest in the InvoiceForge platform, interface, software code,
          trademarks, and design remain the exclusive property of InvoiceForge and its licensors.
        </p>
      </LegalSection>

      <LegalSection id="acceptable-use" title="6. Acceptable Use Policy">
        <p>You agree not to use InvoiceForge to:</p>
        <LegalList
          items={[
            'Create fraudulent, deceptive, phishing, or unauthorized invoices, or engage in money laundering, terrorist financing, or sanctioned transactions.',
            'Send unsolicited bulk emails, spam, or abusive messages through the invoice delivery or reminder features.',
            'Circumvent rate limits, probe or exploit security vulnerabilities, reverse-engineer private endpoints, or interfere with service stability for other users.',
            'Store or distribute unlawful content, malware, or payment card numbers outside hosted processor flows.',
          ]}
        />
      </LegalSection>

      <LegalSection id="availability" title="7. Service Availability, Suspension & Termination">
        <p>
          We strive to maintain reliable availability but do not guarantee uninterrupted or
          error-free operation, and scheduled maintenance or upstream provider outages (such as email
          relays or payment gateways) may occasionally affect delivery or checkout links.
        </p>
        <p>
          You may export your records and close your account at any time in Settings. We reserve the
          right to suspend or terminate accounts that materially breach these Terms, abuse email or
          payment infrastructure, or pose security risks to the platform.
        </p>
      </LegalSection>

      <LegalSection id="disclaimers" title="8. Disclaimers, Tax Advice & Limitation of Liability">
        <p>
          <strong>No Tax, Accounting, or Legal Advice:</strong> Calculations, currency conversions, and
          analytics reports generated by InvoiceForge are provided for convenience only and do not
          constitute certified accounting, tax, or legal advice. Always verify statutory compliance
          with a qualified advisor.
        </p>
        <p>
          TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE SERVICE IS PROVIDED &quot;AS IS&quot;
          AND &quot;AS AVAILABLE&quot; WITHOUT IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
          PARTICULAR PURPOSE, OR NON-INFRINGEMENT. IN NO EVENT SHALL INVOICEFORGE BE LIABLE FOR
          INDIRECT, INCIDENTAL, CONSEQUENTIAL, SPECIAL, OR PUNITIVE DAMAGES, OR LOSS OF PROFITS,
          REVENUE, OR DATA. OUR AGGREGATE LIABILITY FOR ANY CLAIM ARISING OUT OF OR RELATING TO THE
          SERVICE SHALL NOT EXCEED THE GREATER OF THE FEES YOU PAID TO INVOICEFORGE IN THE TWELVE
          (12) MONTHS PRECEDING THE CLAIM OR USD $100.
        </p>
      </LegalSection>

      <LegalSection id="general" title="9. Updates, Governing Law & Contact">
        <p>
          We may update these Terms from time to time. Material updates will be reflected by an
          updated effective date above, and continued use of the Service after updates take effect
          constitutes acceptance. If any provision is held unenforceable, the remaining provisions
          remain in full effect.
        </p>
        <p>
          Questions regarding these Terms or legal notices may be directed to{' '}
          <a href="mailto:legal@invoiceforge.app" className="text-primary underline hover:opacity-80">
            legal@invoiceforge.app
          </a>
          .
        </p>
      </LegalSection>
    </LegalShell>
  );
}
