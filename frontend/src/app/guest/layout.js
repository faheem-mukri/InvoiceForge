const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

const DESCRIPTION =
  'Generate a one-off invoice PDF immediately without creating an account. Add line items, calculate totals, preview live, and download instantly.';

export const metadata = {
  title: 'Free Guest Invoice PDF Generator — InvoiceForge',
  description: DESCRIPTION,
  alternates: { canonical: '/guest' },
  openGraph: {
    title: 'Free Guest Invoice PDF Generator — InvoiceForge',
    description: DESCRIPTION,
    url: '/guest',
    siteName: 'InvoiceForge',
    type: 'website',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'InvoiceForge Quick Invoice' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Free Guest Invoice PDF Generator — InvoiceForge',
    description: DESCRIPTION,
    images: ['/og.png'],
  },
};

const breadcrumbLd = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
    { '@type': 'ListItem', position: 2, name: 'Quick Invoice Generator', item: `${SITE_URL}/guest` },
  ],
};

export default function GuestLayout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      {children}
    </>
  );
}
