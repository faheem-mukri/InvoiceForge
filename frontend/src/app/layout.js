import { DM_Sans } from 'next/font/google';
import ClientProviders from '@/components/layout/ClientProviders';
import './global.css';

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'InvoiceForge',
  description: 'Invoicing, PDF generation, recurring billing, and payment tracking for freelancers and small businesses.',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
  },
  openGraph: {
    title: 'InvoiceForge',
    description: 'Invoicing for freelancers and small businesses',
    siteName: 'InvoiceForge',
    type: 'website',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'InvoiceForge' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'InvoiceForge',
    description: 'Invoicing for freelancers and small businesses',
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${dmSans.className} bg-background text-foreground antialiased`}>
        <ClientProviders>
          {children}
        </ClientProviders>
      </body>
    </html>
  );
}