export const metadata = {
  title: 'Operations Monitor — InvoiceForge',
  description: 'Isolated server-side operations and platform monitoring console.',
  robots: { index: false, follow: false },
};

export default function OpsLayout({ children }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#ops-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3 focus:py-2 focus:rounded-md focus:bg-primary focus:text-primary-foreground focus:text-xs focus:font-semibold"
      >
        Skip to operations monitor
      </a>
      {children}
    </div>
  );
}
