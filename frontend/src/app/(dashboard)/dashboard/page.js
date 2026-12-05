'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DollarSign,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Plus,
  ArrowRight,
  BarChart3,
} from 'lucide-react';

import { useAuth } from '@/context/AuthContext';
import { dashboardApi } from '@/lib/api';
import { formatMoney, formatDate } from '@/lib/format';

import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import StatCard from '@/components/ui/StatCard';
import Badge from '@/components/ui/Badge';
import EmptyState from '@/components/ui/EmptyState';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Tooltip from '@/components/ui/Tooltip';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/Table';
import { SkeletonCards, SkeletonTable } from '@/components/ui/Skeleton';
import SetupChecklist from '@/components/onboarding/SetupChecklist';
import { SETUP_UPDATED_EVENT } from '@/components/onboarding/WelcomeTour';

const ACTION_LABELS = {
  INVOICE_CREATED: 'Invoice created',
  INVOICE_UPDATED: 'Invoice updated',
  INVOICE_SENT: 'Invoice sent',
  INVOICE_RESENT: 'Invoice resent',
  INVOICE_REMINDER_SENT: 'Payment reminder sent',
  INVOICE_MARKED_PAID: 'Marked as paid',
  INVOICE_CANCELLED: 'Invoice cancelled',
  INVOICE_ARCHIVED: 'Invoice archived',
  INVOICE_UNARCHIVED: 'Invoice restored',
  INVOICE_DUPLICATED: 'Invoice duplicated',
  PAYMENT_SUCCEEDED: 'Online payment received',
  CLIENT_CREATED: 'Client added',
};

function formatActivityAction(action) {
  if (!action) return 'Activity';
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const readable = action.replace(/_/g, ' ').toLowerCase();
  return readable.charAt(0).toUpperCase() + readable.slice(1);
}

export default function DashboardPage() {
  const { user, token, loading: authLoading } = useAuth();
  const router = useRouter();

  const [stats, setStats] = useState(null);
  const [setup, setSetup] = useState(null);
  const [monthlyRevenue, setMonthlyRevenue] = useState([]);
  const [recentActivity, setRecentActivity] = useState([]);
  const [recentClients, setRecentClients] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [restored, setRestored] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const onUpdated = () => setReloadTick((t) => t + 1);
    window.addEventListener(SETUP_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(SETUP_UPDATED_EVENT, onUpdated);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (sessionStorage.getItem('accountRestored') === '1') {
      setRestored(true);
      sessionStorage.removeItem('accountRestored');
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (!token) {
      router.replace('/login');
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await dashboardApi.get(token);
        if (cancelled) return;

        const d = res.data;

        setStats({
          totalRevenue: d.revenue.totalBilled,
          paid: d.revenue.collected,
          pending: d.revenue.outstanding,
          overdue: d.revenue.overdue,
          currency: d.revenue.currency || 'USD',
          mixedCurrency: d.revenue.mixedCurrency,
          approximate: d.revenue.approximate,
        });

        setMonthlyRevenue(d.monthlyRevenue || []);
        setRecentActivity(d.recentActivity || []);
        setRecentClients(d.recentClients || []);
        setInvoices(d.recentInvoices || []);
        setSetup(d.setup || null);
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401) {
          router.replace('/login');
          return;
        }
        setError(err.message || 'Could not load dashboard data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [token, authLoading, router, reloadTick]);

  if (authLoading || loading) {
    return (
      <div className="space-y-6">
        <SkeletonCards count={4} />
        <SkeletonTable rows={5} columns={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Overview of your billing, collections, and recent invoices."
        action={
          <>
            <Button asChild variant="secondary" size="sm">
              <Link href="/analytics">
                <BarChart3 className="h-3.5 w-3.5" />
                Reports
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/invoices/new">
                <Plus className="h-3.5 w-3.5" />
                New Invoice
              </Link>
            </Button>
          </>
        }
      />

      {error && <Alert variant="error">{error}</Alert>}

      {restored && (
        <Alert variant="success">
          Welcome back — your account was scheduled for deletion, but logging in cancelled it. Everything has been restored.
        </Alert>
      )}

      <SetupChecklist setup={setup} userId={user?.id} />

      {/* Summary KPIs */}
      {stats && (
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard
              title="Total Billed"
              value={formatMoney(stats.totalRevenue, stats.currency)}
              icon={<DollarSign className="h-4 w-4" />}
              trend="All issued invoices"
              variant="default"
            />
            <StatCard
              title="Collected"
              value={formatMoney(stats.paid, stats.currency)}
              icon={<CheckCircle2 className="h-4 w-4" />}
              trend="Paid in full"
              variant="success"
            />
            <StatCard
              title="Outstanding"
              value={formatMoney(stats.pending, stats.currency)}
              icon={<Clock className="h-4 w-4" />}
              trend="Awaiting payment"
              variant="warning"
            />
            <StatCard
              title="Overdue"
              value={formatMoney(stats.overdue, stats.currency)}
              icon={<AlertTriangle className="h-4 w-4" />}
              trend="Past due date"
              variant="danger"
            />
          </div>

          {stats.mixedCurrency && (
            <p className="text-xs text-muted-foreground">
              Totals converted to {stats.currency}
              {stats.approximate ? ' (approximate rates)' : ' at current exchange rates'}.
            </p>
          )}
        </div>
      )}

      {/* Revenue trend + Activity */}
      {stats && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2 p-5">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Monthly Revenue</h2>
                <p className="text-xs text-muted-foreground">
                  Last 6 months · Billed vs. collected ({stats.currency})
                </p>
              </div>
              <Link
                href="/analytics"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                Full report <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {(() => {
              const maxVal = Math.max(
                1,
                ...monthlyRevenue.map((m) => Math.max(m.billed || 0, m.collected || 0))
              );
              return (
                <div className="grid grid-cols-6 gap-3 items-end h-44 pt-4 border-b border-border/60 pb-2">
                  {monthlyRevenue.map((m) => {
                    const billedH = Math.round(((m.billed || 0) / maxVal) * 100);
                    const collectedH = Math.round(((m.collected || 0) / maxVal) * 100);
                    return (
                      <div key={m.month} className="flex flex-col items-center gap-2 h-full justify-end">
                        <div className="w-full flex items-end justify-center gap-1.5 h-32">
                          <Tooltip content={`Billed: ${formatMoney(m.billed || 0, stats.currency)}`}>
                            <div
                              style={{ height: `${Math.max(billedH, m.billed ? 6 : 2)}%` }}
                              className="w-3 sm:w-4 rounded-t bg-blue-200 dark:bg-blue-900/60 transition-colors hover:bg-blue-300 dark:hover:bg-blue-800/70"
                            />
                          </Tooltip>
                          <Tooltip content={`Collected: ${formatMoney(m.collected || 0, stats.currency)}`}>
                            <div
                              style={{ height: `${Math.max(collectedH, m.collected ? 6 : 2)}%` }}
                              className="w-3 sm:w-4 rounded-t bg-primary transition-colors hover:bg-primary/85"
                            />
                          </Tooltip>
                        </div>
                        <span className="text-[11px] font-medium text-muted-foreground">{m.label}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-200 dark:bg-blue-900/60" /> Billed
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-primary" /> Collected
              </span>
            </div>
          </Card>

          <Card className="p-5 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-foreground">Recent Activity</h2>
              {recentClients.length > 0 && (
                <Link href="/clients" className="text-xs text-primary hover:underline">
                  Clients
                </Link>
              )}
            </div>
            {recentActivity.length === 0 ? (
              <p className="text-xs text-muted-foreground py-10 text-center flex-1 flex items-center justify-center">
                No activity recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-border/70 text-xs">
                {recentActivity.slice(0, 6).map((ev) => (
                  <li key={ev.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">
                        {formatActivityAction(ev.action)}
                      </p>
                      {ev.metadata?.invoice_number && (
                        <p className="text-[11px] text-muted-foreground font-mono mt-0.5">
                          {ev.metadata.invoice_number}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                      {formatDate(ev.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {/* Recent Invoices */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Recent Invoices</h2>
          <Link
            href="/invoices"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            View all <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {invoices.length === 0 ? (
          <Card className="p-0">
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No invoices yet"
              description="Create your first invoice to start tracking payments."
              action={{ label: 'Create Invoice', href: '/invoices/new' }}
            />
          </Card>
        ) : (
          <>
            <div className="sm:hidden space-y-2">
              {invoices.map((inv) => (
                <Link
                  key={inv.id}
                  href={`/invoices/${inv.id}`}
                  className="w-full bg-card border border-border rounded-lg p-3.5 flex items-center justify-between gap-3 hover:border-ring/50 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-foreground truncate">{inv.client_name}</p>
                    <p className="text-xs font-mono text-muted-foreground mt-0.5">
                      {inv.invoice_number} · {formatDate(inv.due_date)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <p className="font-semibold text-sm tabular-nums text-foreground">
                      {formatMoney(inv.total_amount, inv.currency)}
                    </p>
                    <Badge status={inv.status} />
                  </div>
                </Link>
              ))}
            </div>

            <div className="hidden sm:block rounded-lg border border-border bg-card overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Invoice</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead className="hidden sm:table-cell">Due Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((inv) => (
                    <TableRow
                      key={inv.id}
                      className="cursor-pointer"
                      onClick={() => router.push(`/invoices/${inv.id}`)}
                    >
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        <Link href={`/invoices/${inv.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-primary">
                          {inv.invoice_number}
                        </Link>
                      </TableCell>
                      <TableCell className="font-medium text-foreground">{inv.client_name}</TableCell>
                      <TableCell className="text-muted-foreground hidden sm:table-cell">
                        {formatDate(inv.due_date)}
                      </TableCell>
                      <TableCell>
                        <Badge status={inv.status} />
                      </TableCell>
                      <TableCell className="text-right font-semibold text-foreground tabular-nums">
                        {formatMoney(inv.total_amount, inv.currency)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>

      {/* Compact recent clients strip */}
      {recentClients.length > 0 && (
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-foreground">Recent Clients</h2>
            <Link href="/clients" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Manage clients <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 divide-y sm:divide-y-0 sm:divide-x divide-border">
            {recentClients.map((c) => (
              <Link
                key={c.id}
                href="/clients"
                className="pt-2 sm:pt-0 sm:pl-3 first:pt-0 first:pl-0 group"
              >
                <p className="text-sm font-medium text-foreground truncate group-hover:text-primary transition-colors">
                  {c.client_name}
                </p>
                <p className="text-xs text-muted-foreground truncate mt-0.5">
                  {c.company_name || c.email || 'Saved client'}
                </p>
              </Link>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
