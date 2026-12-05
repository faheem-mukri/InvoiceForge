import { ImageResponse } from 'next/og';

export const runtime = 'edge';

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          backgroundColor: '#f8fafc',
          color: '#0f172a',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <span style={{ fontSize: '32px', fontWeight: 700, letterSpacing: '-0.03em' }}>
            InvoiceForge
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '900px' }}>
          <div
            style={{
              fontSize: '56px',
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
              color: '#0f172a',
            }}
          >
            Calm, fast invoicing from draft to settled payment.
          </div>
          <div
            style={{
              fontSize: '26px',
              lineHeight: 1.4,
              color: '#475569',
            }}
          >
            Branded PDFs, embedded UPI QR codes, strict private invoice storage, and multi-sheet Excel reports.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '32px',
            borderTop: '2px solid #e2e8f0',
            paddingTop: '24px',
            fontSize: '20px',
            color: '#334155',
            fontWeight: 600,
          }}
        >
          <span>Structured Invoice Editor</span>
          <span>•</span>
          <span>Private PDF &amp; UPI QR</span>
          <span>•</span>
          <span>Analytics &amp; Excel Export</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
