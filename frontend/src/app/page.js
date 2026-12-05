import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

import LandingNav from '@/components/landing/LandingNav';
import DashboardShowcase from '@/components/landing/DashboardShowcase';
import FeatureShowcases from '@/components/landing/FeatureShowcases';
import WorkflowSection from '@/components/landing/WorkflowSection';
import Faq from '@/components/landing/Faq';
import { FAQ_ITEMS } from '@/components/landing/faqData';
import Button from '@/components/ui/Button';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
const TITLE = 'InvoiceForge — Create Invoices, Manage Payments, Stay Organised';
const DESCRIPTION =
  'Create professional invoices, generate Classic, Modern, or Minimal PDFs with optional UPI QR codes, organise clients and products, automate recurring billing, and connect supported payment channels.';

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    'invoice generator',
    'invoicing software',
    'freelancer invoicing',
    'UPI QR code invoice PDF',
    'recurring invoices',
    'Stripe Razorpay PayPal Wise invoicing',
    'Excel invoice export',
  ],
  alternates: { canonical: '/' },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: '/',
    siteName: 'InvoiceForge',
    type: 'website',
    locale: 'en_US',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'InvoiceForge' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: ['/og.png'],
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      name: 'InvoiceForge',
      url: SITE_URL,
      logo: `${SITE_URL}/icon.svg`,
    },
    {
      '@type': 'WebSite',
      name: 'InvoiceForge',
      url: SITE_URL,
      description: DESCRIPTION,
      inLanguage: 'en',
    },
    {
      '@type': 'SoftwareApplication',
      name: 'InvoiceForge',
      url: SITE_URL,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      inLanguage: 'en',
      description: DESCRIPTION,
      featureList: [
        'Itemized invoice editor with live totals and saved client/product selection',
        'Classic, Modern, and Minimal PDF invoice templates with custom accent color',
        'Account-free guest PDF invoice builder',
        'Embedded UPI QR codes and bank transfer instructions on invoices',
        'Weekly, monthly, and quarterly recurring invoice schedules',
        'Stripe, Razorpay, PayPal, and Wise configuration support',
        'CSV bulk import for clients and product catalogs',
        'Multi-sheet Excel (.xlsx) and CSV analytics exports',
      ],
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    },
    {
      '@type': 'FAQPage',
      mainEntity: FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    },
  ],
};

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-3 focus:py-2 focus:rounded-md focus:bg-primary focus:text-primary-foreground focus:text-xs focus:font-medium"
      >
        Skip to content
      </a>

      <LandingNav />

      <main id="main">
        {/* ── Hero ── */}
        <section className="pt-16 sm:pt-24 pb-12 sm:pb-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.06] text-foreground">
            Create invoices. Get paid. Stay organised.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Create professional invoices, manage payments, and keep your billing organised — without
            the complexity.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button asChild size="lg" className="w-full sm:w-auto px-6">
              <Link href="/register">
                Get started
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="w-full sm:w-auto px-6">
              <Link href="/guest">Try the free invoice builder</Link>
            </Button>
          </div>
        </section>

        {/* ── Dominant Product Showcase: Real Workspace Dashboard ── */}
        <section
          aria-label="InvoiceForge dashboard workspace"
          className="pb-16 sm:pb-24 px-4 sm:px-6 lg:px-8 max-w-[1360px] mx-auto"
        >
          <DashboardShowcase />
        </section>

        {/* ── Varied Feature Showcases ── */}
        <div className="border-t border-border max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <FeatureShowcases />
        </div>

        {/* ── Interactive Workflow & Supported Payment Channels ── */}
        <div className="border-t border-border max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <WorkflowSection />
        </div>

        {/* ── FAQ ── */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="border-t border-border max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24"
        >
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-4 space-y-4">
              <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                Questions
              </p>
              <h2
                id="faq-heading"
                className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground"
              >
                Common questions
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Straight answers about PDF invoices, recurring billing, and supported payment methods.
              </p>
              <div className="pt-2">
                <Link
                  href="/guest"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
                >
                  Try the free invoice builder
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
            <div className="lg:col-span-8">
              <Faq />
            </div>
          </div>
        </section>

        {/* ── Final High-Contrast CTA ── */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-24">
          <div className="rounded-xl bg-slate-900 text-slate-50 dark:bg-card dark:text-foreground border border-slate-800 dark:border-border px-6 sm:px-12 py-12 sm:py-16 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-2.5 max-w-xl">
              <p className="text-xs font-mono uppercase tracking-wider text-slate-400 dark:text-muted-foreground">
                Start Billing
              </p>
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight">
                Ready to simplify your invoicing?
              </h2>
              <p className="text-sm sm:text-base text-slate-300 dark:text-muted-foreground">
                Start creating invoices with your own branding and payment details in minutes.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
              <Button asChild size="lg" className="px-6">
                <Link href="/register">
                  Get started
                  <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="px-5 border-slate-700 bg-transparent text-slate-100 hover:bg-slate-800 dark:border-border dark:text-foreground dark:hover:bg-accent"
              >
                <Link href="/guest">Try free builder</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* ── Minimal Footer ── */}
      <footer className="border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6 text-xs text-muted-foreground">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span className="font-bold text-sm text-foreground">
                InvoiceForge
              </span>
              <span>© {new Date().getFullYear()}</span>
            </div>
            <p>Product-focused invoicing, PDF billing, and payment tracking.</p>
          </div>

          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2" aria-label="Footer navigation">
            <a href="#features" className="hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-foreground transition-colors">
              Workflow
            </a>
            <Link href="/guest" className="hover:text-foreground transition-colors">
              Guest PDF Builder
            </Link>
            <Link href="/login" className="hover:text-foreground transition-colors">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-foreground transition-colors">
              Create account
            </Link>
            <Link href="/privacy" className="hover:text-foreground transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-foreground transition-colors">
              Terms of Service
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
