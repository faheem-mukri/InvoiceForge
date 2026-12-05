import AuthShell from '@/components/layout/AuthShell';

export const metadata = {
  title: 'Sign In — InvoiceForge',
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }) {
  return <AuthShell>{children}</AuthShell>;
}
