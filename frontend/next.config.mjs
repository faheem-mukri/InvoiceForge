/** @type {import('next').NextConfig} */

// Origin of the Express API. Server-side only (not NEXT_PUBLIC_*) because it is
// used by the rewrite proxy below, which runs on the server/edge.
const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:4000').replace(/\/$/, '');

function tryOrigin(rawUrl) {
  if (!rawUrl || rawUrl.startsWith('/')) return null;
  try {
    return new URL(rawUrl).origin;
  } catch {
    return null;
  }
}

const isProd = process.env.NODE_ENV === 'production';
const apiOrigins = Array.from(
  new Set(
    [
      tryOrigin(process.env.NEXT_PUBLIC_API_URL),
      tryOrigin(BACKEND_URL),
      ...(!isProd ? ['http://localhost:4000', 'http://127.0.0.1:4000'] : []),
    ].filter(Boolean)
  )
);

const nextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  async headers() {
    const scriptSources = [
      "'self'",
      "'unsafe-inline'",
      ...(isProd ? [] : ["'unsafe-eval'"]),
      'https://accounts.google.com',
    ];
    const connectSources = [
      "'self'",
      ...apiOrigins,
      'https://accounts.google.com',
      ...(isProd ? [] : ['ws://localhost:3000', 'ws://127.0.0.1:3000']),
    ];

    const cspDirectives = [
      "default-src 'self'",
      `script-src ${scriptSources.join(' ')}`,
      "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      `connect-src ${connectSources.join(' ')}`,
      "frame-src 'self' https://accounts.google.com",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self' https://checkout.stripe.com https://www.paypal.com https://api.razorpay.com",
    ].join('; ');

    const securityHeaders = [
      { key: 'Content-Security-Policy', value: cspDirectives },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      { key: 'X-DNS-Prefetch-Control', value: 'on' },
    ];
    if (isProd) {
      securityHeaders.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains',
      });
    }
    return [
      {
        source: '/((?!_next/static|_next/image|favicon.ico).*)',
        headers: securityHeaders,
      },
    ];
  },
  // Proxy the API through this Next.js app so the browser only ever talks to
  // ONE origin. That makes auth cookies FIRST-PARTY, which is required for
  // iOS Safari/Chrome (all iOS browsers use WebKit) and any browser blocking
  // third-party cookies — cross-site SameSite=None cookies are dropped there.
  //
  // The client calls /api/... (see NEXT_PUBLIC_API_URL default in lib/api.js)
  // and Next forwards it to the backend, preserving cookies transparently.
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${BACKEND_URL}/:path*`,
      },
    ];
  },
};

export default nextConfig;
