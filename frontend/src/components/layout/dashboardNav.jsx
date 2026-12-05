// Shared navigation config for the dashboard, used by both the desktop sidebar
// and the mobile drawer so the two never drift apart.
import {
  LayoutGrid,
  FileText,
  FilePlus2,
  Repeat,
  Users,
  Package,
  CreditCard,
  BarChart3,
  Settings,
} from 'lucide-react';

export const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutGrid },
  { href: '/invoices', label: 'Invoices', icon: FileText },
  { href: '/invoices/new', label: 'New Invoice', icon: FilePlus2 },
  { href: '/recurring', label: 'Recurring', icon: Repeat },
  { href: '/clients', label: 'Clients', icon: Users },
  { href: '/products', label: 'Products', icon: Package },
  { href: '/payments', label: 'Payments', icon: CreditCard },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function isNavItemActive(pathname, href) {
  if (href === '/invoices') {
    return pathname === '/invoices' || /^\/invoices\/(?!new$).+/.test(pathname);
  }
  if (href === '/clients') {
    return pathname === '/clients' || pathname.startsWith('/clients/');
  }
  if (href === '/products') {
    return pathname === '/products' || pathname.startsWith('/products/');
  }
  return pathname === href;
}

export function BrandMark() {
  return (
    <span className="font-bold text-base tracking-tight text-foreground">
      InvoiceForge
    </span>
  );
}
