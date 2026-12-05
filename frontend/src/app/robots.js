const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

const DISALLOW_PRIVATE = [
  '/dashboard',
  '/invoices',
  '/recurring',
  '/clients',
  '/products',
  '/payments',
  '/analytics',
  '/ops',
  '/settings',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/api',
];

export default function robots() {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/guest', '/privacy', '/terms'],
        disallow: DISALLOW_PRIVATE,
      },
      {
        userAgent: 'Google-Extended',
        allow: ['/', '/guest', '/privacy', '/terms'],
        disallow: DISALLOW_PRIVATE,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
