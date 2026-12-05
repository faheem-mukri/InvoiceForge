'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Plus,
} from 'lucide-react';

import { NAV } from '@/components/layout/dashboardNav';
import StatCard from '@/components/ui/StatCard';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/Table';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

const CURRENCY = 'USD';

const STATS = [
  {
    title: 'Total Billed',
    value: formatMoney(4825000, CURRENCY),
    icon: <DollarSign className="h-4 w-4" />,
    variant: 'default',
  },
  {
    title: 'Collected',
    value: formatMoney(3940000, CURRENCY),
    icon: <CheckCircle2 className="h-4 w-4" />,
    variant: 'success',
  },
  {
    title: 'Outstanding',
    value: formatMoney(725000, CURRENCY),
    icon: <Clock className="h-4 w-4" />,
    variant: 'warning',
  },
  {
    title: 'Overdue',
    value: formatMoney(160000, CURRENCY),
    icon: <AlertTriangle className="h-4 w-4" />,
    variant: 'danger',
  },
];

const MONTHLY_REVENUE = [
  { month: '2025-10', label: 'Oct', billed: 620000, collected: 540000 },
  { month: '2025-11', label: 'Nov', billed: 740000, collected: 680000 },
  { month: '2025-12', label: 'Dec', billed: 695000, collected: 615000 },
  { month: '2026-01', label: 'Jan', billed: 880000, collected: 790000 },
  { month: '2026-02', label: 'Feb', billed: 910000, collected: 755000 },
  { month: '2026-03', label: 'Mar', billed: 980000, collected: 560000 },
];

const RECENT_ACTIVITY = [
  { id: 'ev-1', action: 'Invoice marked paid', invoice: 'INV-1042', date: 'Mar 28' },
  { id: 'ev-2', action: 'Invoice emailed to client', invoice: 'INV-1044', date: 'Mar 26' },
  { id: 'ev-3', action: 'Recurring draft generated', invoice: 'INV-1045', date: 'Mar 24' },
  { id: 'ev-4', action: 'Due reminder scheduled', invoice: 'INV-1041', date: 'Mar 21' },
];

const RECENT_INVOICES = [
  { id: '1', number: 'INV-1045', client: 'Kestrel Architecture', due: 'Apr 14, 2026', status: 'SENT', amount: 345000 },
  { id: '2', number: 'INV-1044', client: 'Linear Labs Studio', due: 'Apr 08, 2026', status: 'SENT', amount: 380000 },
  { id: '3', number: 'INV-1042', client: 'Bramble & Co.', due: 'Mar 28, 2026', status: 'PAID', amount: 465000 },
  { id: '4', number: 'INV-1041', client: 'Alder Logistics', due: 'Mar 12, 2026', status: 'OVERDUE', amount: 160000 },
  { id: '5', number: 'INV-1040', client: 'Marigold Press', due: 'Apr 22, 2026', status: 'DRAFT', amount: 125000 },
];

const STATUS_FILTERS = ['ALL', 'PAID', 'SENT', 'OVERDUE', 'DRAFT'];

export default function DashboardShowcase() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [hoveredMonth, setHoveredMonth] = useState(MONTHLY_REVENUE[MONTHLY_REVENUE.length - 1]);

  const maxMonthly = Math.max(
    1,
    ...MONTHLY_REVENUE.map((m) => Math.max(m.billed, m.collected))
  );

  const visibleInvoices =
    statusFilter === 'ALL'
      ? RECENT_INVOICES
      : RECENT_INVOICES.filter((inv) => inv.status === statusFilter);

  return (
    <div
      className="rounded-xl border border-border bg-background text-foreground shadow-xl shadow-slate-900/[0.06] dark:shadow-black/40 overflow-hidden"
      aria-label="InvoiceForge dashboard interface preview"
    >
      {/* Desktop Dashboard Composition */}
      <div className="hidden md:grid md:grid-cols-[216px_1fr]">
        {/* Real Dashboard Sidebar */}
        <aside className="border-r border-border bg-card flex flex-col justify-between p-4">
          <div className="space-y-5">
            <div className="px-2.5 pt-1 flex items-center justify-between">
              <span className="font-bold text-sm tracking-tight text-foreground">InvoiceForge</span>
              <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                Workspace
              </span>
            </div>

            <nav aria-label="Dashboard navigation preview" className="space-y-0.5">
              {NAV.map((item) => {
                const Icon = item.icon;
                const active = item.href === '/dashboard';
                return (
                  <div
                    key={item.href}
                    className={cn(
                      'flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs transition-colors select-none',
                      active
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'text-muted-foreground'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="pt-4 mt-4 border-t border-border px-2.5 space-y-0.5">
            <p className="text-xs font-medium text-foreground truncate">Northwind Studio</p>
            <p className="text-[11px] text-muted-foreground font-mono">USD · Net 15</p>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <div className="p-6 lg:p-7 space-y-5 bg-background">
          {/* Header */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold tracking-tight text-foreground">Dashboard</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Welcome back — here is your billing overview
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
              <Plus className="h-3.5 w-3.5" />
              New Invoice
            </div>
          </div>

          {/* KPI Grid */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
            {STATS.map((stat) => (
              <StatCard
                key={stat.title}
                title={stat.title}
                value={stat.value}
                icon={stat.icon}
                variant={stat.variant}
              />
            ))}
          </div>

          {/* Monthly Revenue + Recent Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2 mb-1">
                <div>
                  <h4 className="text-xs sm:text-sm font-semibold text-foreground">Monthly Revenue</h4>
                  <p className="text-[11px] text-muted-foreground">
                    Last 6 months · Billed vs. collected ({CURRENCY})
                  </p>
                </div>
                <div className="text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                  <span className="font-medium text-foreground">{hoveredMonth.label}:</span>{' '}
                  {formatMoney(hoveredMonth.collected, CURRENCY)} / {formatMoney(hoveredMonth.billed, CURRENCY)}
                </div>
              </div>

              <div className="grid grid-cols-6 gap-3 items-end h-36 pt-3 border-b border-border/60 pb-2">
                {MONTHLY_REVENUE.map((m) => {
                  const billedH = Math.round((m.billed / maxMonthly) * 100);
                  const collectedH = Math.round((m.collected / maxMonthly) * 100);
                  const isSelected = hoveredMonth.month === m.month;
                  return (
                    <button
                      key={m.month}
                      type="button"
                      onMouseEnter={() => setHoveredMonth(m)}
                      onFocus={() => setHoveredMonth(m)}
                      onClick={() => setHoveredMonth(m)}
                      className="flex flex-col items-center gap-1.5 h-full justify-end focus:outline-none group"
                    >
                      <div className="w-full flex items-end justify-center gap-1.5 h-24">
                        <div
                          style={{ height: `${Math.max(billedH, 6)}%` }}
                          className={cn(
                            'w-3 lg:w-3.5 rounded-t transition-colors',
                            isSelected
                              ? 'bg-blue-300 dark:bg-blue-800'
                              : 'bg-blue-200 dark:bg-blue-900/60 group-hover:bg-blue-300'
                          )}
                        />
                        <div
                          style={{ height: `${Math.max(collectedH, 6)}%` }}
                          className={cn(
                            'w-3 lg:w-3.5 rounded-t transition-colors',
                            isSelected ? 'bg-primary' : 'bg-primary/85 group-hover:bg-primary'
                          )}
                        />
                      </div>
                      <span
                        className={cn(
                          'text-[11px] font-medium transition-colors',
                          isSelected ? 'text-foreground' : 'text-muted-foreground'
                        )}
                      >
                        {m.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-4 mt-2.5 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-blue-200 dark:bg-blue-900/60" /> Billed
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-primary" /> Collected
                </span>
              </div>
            </Card>

            <Card className="p-4 sm:p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-xs sm:text-sm font-semibold text-foreground">Recent Activity</h4>
                <span className="text-[11px] text-primary font-medium inline-flex items-center gap-0.5">
                  Clients <ArrowRight className="h-3 w-3" />
                </span>
              </div>
              <ul className="divide-y divide-border/70 flex-1">
                {RECENT_ACTIVITY.map((ev) => (
                  <li key={ev.id} className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground truncate">{ev.action}</p>
                      <p className="text-[11px] text-muted-foreground font-mono mt-0.5">{ev.invoice}</p>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                      {ev.date}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          {/* Recent Invoices Table */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-xs sm:text-sm font-semibold text-foreground">Recent Invoices</h4>
              <div className="flex items-center gap-1 text-[11px]" role="tablist" aria-label="Filter recent invoices">
                {STATUS_FILTERS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === status}
                    onClick={() => setStatusFilter(status)}
                    className={cn(
                      'px-2 py-0.5 rounded transition-colors font-medium',
                      statusFilter === status
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {status === 'ALL' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Invoice</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleInvoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {inv.number}
                      </TableCell>
                      <TableCell className="font-medium text-foreground text-xs sm:text-sm">
                        {inv.client}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs tabular-nums">
                        {inv.due}
                      </TableCell>
                      <TableCell>
                        <Badge status={inv.status} />
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-foreground text-xs sm:text-sm">
                        {formatMoney(inv.amount, CURRENCY)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </div>

      {/* Deliberate Mobile Dashboard Preview (no unreadable desktop shrink) */}
      <div className="md:hidden p-4 space-y-4 bg-background">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
              Northwind Studio
            </p>
            <h3 className="text-base font-semibold text-foreground">Dashboard</h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
            <Plus className="h-3.5 w-3.5" /> New
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {STATS.map((stat) => (
            <StatCard
              key={stat.title}
              title={stat.title}
              value={stat.value}
              icon={stat.icon}
              variant={stat.variant}
              className="p-3"
            />
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-foreground">Recent Invoices</h4>
            <span className="text-[11px] text-muted-foreground font-mono">USD</span>
          </div>
          <div className="space-y-2">
            {RECENT_INVOICES.slice(0, 3).map((inv) => (
              <div
                key={inv.id}
                className="bg-card border border-border rounded-lg p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm text-foreground truncate">{inv.client}</p>
                  <p className="text-xs font-mono text-muted-foreground mt-0.5">
                    {inv.number} · {inv.due}
                  </p>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <p className="font-semibold text-sm tabular-nums text-foreground">
                    {formatMoney(inv.amount, CURRENCY)}
                  </p>
                  <Badge status={inv.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
