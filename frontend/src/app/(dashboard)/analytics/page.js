'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { analyticsApi } from '@/lib/api';
import { formatMoney, formatDate } from '@/lib/format';

import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import StatCard from '@/components/ui/StatCard';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import { SkeletonCards, SkeletonTable } from '@/components/ui/Skeleton';

const RANGES = [
  { id: '6m', label: 'Last 6 Months', params: { months: 6 } },
  { id: '12m', label: 'Last 12 Months', params: { months: 12 } },
  { id: 'this-month', label: 'This Month', params: () => ({ month: new Date().toISOString().slice(0, 7) }) },
  {
    id: 'last-month',
    label: 'Last Month',
    params: () => {
      const d = new Date();
      d.setUTCMonth(d.getUTCMonth() - 1);
      return { month: d.toISOString().slice(0, 7) };
    },
  },
];

export default function AnalyticsPage() {
  const { token, loading: authLoading } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [range, setRange] = useState('12m');
  const [customMonth, setCustomMonth] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');

  const buildParams = useCallback(() => {
    if (customMonth) return { month: customMonth };
    const found = RANGES.find((r) => r.id === range) || RANGES[1];
    return typeof found.params === 'function' ? found.params() : found.params;
  }, [range, customMonth]);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await analyticsApi.overview(token, buildParams());
      setData(res.data);
    } catch (err) {
      if (err.status === 401) {
        router.replace('/login');
        return;
      }
      setError(err.message || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  }, [token, buildParams, router]);

  useEffect(() => {
    if (authLoading) return;
    if (!token) {
      router.replace('/login');
      return;
    }
    load();
  }, [authLoading, token, load, router]);

  async function handleExport(format) {
    setExporting(format);
    try {
      const { blob, filename } = await analyticsApi.exportReport(token, {
        ...buildParams(),
        format,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || `invoiceforge-report.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${format.toUpperCase()} report.`);
    } catch (err) {
      toast.error(err.message || 'Export failed.');
    } finally {
      setExporting('');
    }
  }

  if (authLoading || loading) {
    return (
      <div className="space-y-6">
        <SkeletonCards count={4} />
        <SkeletonTable rows={6} columns={5} />
      </div>
    );
  }

  const s = data?.summary || {};
  const cur = s.currency || 'USD';
  const monthly = data?.monthly || [];
  const maxMonthly = Math.max(1, ...monthly.map((m) => Math.max(m.billed || 0, m.collected || 0)));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Monthly Reports"
        description="Track revenue trends, overdue aging, top clients, and export reports to Excel."
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => handleExport('csv')}
              disabled={!!exporting}
            >
              {exporting === 'csv' ? <Spinner size={16} /> : 'Export CSV'}
            </Button>
            <Button onClick={() => handleExport('xlsx')} disabled={!!exporting}>
              {exporting === 'xlsx' ? <Spinner size={16} /> : 'Export Excel (.xlsx)'}
            </Button>
          </div>
        }
      />

      {/* Period controls */}
      <div className="flex flex-wrap items-center gap-2">
        {RANGES.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => {
              setCustomMonth('');
              setRange(r.id);
            }}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              !customMonth && range === r.id
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-800'
            }`}
          >
            {r.label}
          </button>
        ))}
        <div className="flex items-center gap-2 ml-auto">
          <label htmlFor="analytics-month" className="text-xs text-gray-500 dark:text-gray-400">
            Specific month:
          </label>
          <input
            id="analytics-month"
            type="month"
            value={customMonth}
            onChange={(e) => setCustomMonth(e.target.value)}
            className="px-3 py-1.5 rounded-lg text-sm border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-gray-900 dark:text-white"
          />
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Total Billed"
          value={formatMoney(s.totalBilled || 0, cur)}
          trend={`${s.invoiceCount || 0} invoices`}
          variant="default"
        />
        <StatCard
          title="Collected"
          value={formatMoney(s.collected || 0, cur)}
          trend={`${s.collectionRate ?? 0}% collection rate`}
          variant="success"
        />
        <StatCard
          title="Outstanding"
          value={formatMoney(s.outstanding || 0, cur)}
          trend={`Avg invoice ${formatMoney(s.avgInvoiceValue || 0, cur)}`}
          variant="warning"
        />
        <StatCard
          title="Overdue"
          value={formatMoney(s.overdue || 0, cur)}
          trend={s.avgDaysToPay != null ? `Avg pay time ${s.avgDaysToPay}d` : `${s.overdueCount || 0} overdue`}
          variant="danger"
        />
      </div>

      {s.mixedCurrency && (
        <p className="text-xs text-gray-400 dark:text-gray-500">
          Amounts normalized to {cur}
          {s.approximate ? ' (approximate fallback FX rates)' : ' at live exchange rates'}.
        </p>
      )}

      {/* Monthly Chart + Payment Methods */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Monthly Revenue Breakdown</h2>
              <p className="text-xs text-gray-400 dark:text-gray-500">
                {data?.period?.from} to {data?.period?.to}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-blue-200 dark:bg-blue-900/60" /> Billed</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-blue-600 dark:bg-blue-500" /> Collected</span>
            </div>
          </div>

          {monthly.length === 0 ? (
            <p className="text-sm text-gray-400 py-10 text-center">No data in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <div className="flex items-end gap-3 h-52 min-w-[420px] pt-4">
                {monthly.map((m) => {
                  const bH = Math.round(((m.billed || 0) / maxMonthly) * 100);
                  const cH = Math.round(((m.collected || 0) / maxMonthly) * 100);
                  return (
                    <div key={m.month} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                      <div className="w-full flex items-end justify-center gap-1 h-40">
                        <div
                          title={`${m.label} Billed: ${formatMoney(m.billed, cur)}`}
                          style={{ height: `${Math.max(bH, m.billed ? 5 : 2)}%` }}
                          className="w-3 sm:w-4 rounded-t bg-blue-200 dark:bg-blue-900/60"
                        />
                        <div
                          title={`${m.label} Collected: ${formatMoney(m.collected, cur)}`}
                          style={{ height: `${Math.max(cH, m.collected ? 5 : 2)}%` }}
                          className="w-3 sm:w-4 rounded-t bg-blue-600 dark:bg-blue-500"
                        />
                      </div>
                      <span className="text-[11px] text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        {m.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">By Payment Method</h2>
          {(data?.byPaymentMethod || []).length === 0 ? (
            <p className="text-xs text-gray-400 dark:text-gray-500 py-8 text-center">No paid invoices in this period.</p>
          ) : (
            <div className="space-y-3">
              {data.byPaymentMethod.map((pm) => {
                const pct = s.collected > 0 ? Math.round((pm.amount / s.collected) * 100) : 0;
                return (
                  <div key={pm.method} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-gray-700 dark:text-gray-300">
                        {pm.method.replace(/_/g, ' ')} ({pm.count})
                      </span>
                      <span className="tabular-nums text-gray-900 dark:text-white font-semibold">
                        {formatMoney(pm.amount, cur)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-3 border-t border-gray-100 dark:border-slate-800 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Overdue Aging</h3>
            {(data?.overdueAging || []).map((a) => (
              <div key={a.bucket} className="flex justify-between text-xs">
                <span className="text-gray-500 dark:text-gray-400">{a.bucket} ({a.count})</span>
                <span className="tabular-nums font-medium text-gray-900 dark:text-white">
                  {formatMoney(a.amount, cur)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Top Clients & Monthly Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="space-y-3 overflow-x-auto">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Top Clients</h2>
          {(data?.topClients || []).length === 0 ? (
            <p className="text-xs text-gray-400 py-6 text-center">No client invoices in this period.</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-200 dark:border-slate-800 text-gray-400 uppercase">
                  <th className="text-left py-2">Client</th>
                  <th className="text-right py-2">Invoices</th>
                  <th className="text-right py-2">Billed</th>
                  <th className="text-right py-2">Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {data.topClients.map((c) => (
                  <tr key={c.client_name}>
                    <td className="py-2.5 font-medium text-gray-900 dark:text-white">{c.client_name}</td>
                    <td className="py-2.5 text-right text-gray-500">{c.count}</td>
                    <td className="py-2.5 text-right tabular-nums">{formatMoney(c.billed, cur)}</td>
                    <td className="py-2.5 text-right tabular-nums text-green-600 dark:text-green-400">{formatMoney(c.collected, cur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="space-y-3 overflow-x-auto">
          <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Monthly Ledger</h2>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-200 dark:border-slate-800 text-gray-400 uppercase">
                <th className="text-left py-2">Month</th>
                <th className="text-right py-2">Count</th>
                <th className="text-right py-2">Billed</th>
                <th className="text-right py-2">Collected</th>
                <th className="text-right py-2">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
              {monthly.map((m) => (
                <tr key={m.month}>
                  <td className="py-2.5 font-medium text-gray-900 dark:text-white">{m.label}</td>
                  <td className="py-2.5 text-right text-gray-500">{m.count}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatMoney(m.billed, cur)}</td>
                  <td className="py-2.5 text-right tabular-nums text-green-600 dark:text-green-400">{formatMoney(m.collected, cur)}</td>
                  <td className="py-2.5 text-right tabular-nums text-amber-600 dark:text-amber-400">{formatMoney(m.outstanding, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      {/* Activity Feed */}
      <Card className="space-y-3">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Recent Audit Activity</h2>
        {(data?.recentActivity || []).length === 0 ? (
          <p className="text-xs text-gray-400">No events recorded yet.</p>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-slate-800 text-xs">
            {data.recentActivity.map((ev) => (
              <div key={ev.id} className="py-2 flex items-center justify-between gap-4">
                <div>
                  <span className="font-medium text-gray-800 dark:text-gray-200">{ev.action}</span>
                  <span className="text-gray-400 ml-2">{ev.entity_type}</span>
                  {ev.metadata?.invoice_number && (
                    <span className="ml-2 font-mono text-gray-500">{ev.metadata.invoice_number}</span>
                  )}
                </div>
                <span className="text-gray-400 shrink-0">{formatDate(ev.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
