'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Database,
  LogOut,
  RefreshCw,
  Server,
  ShieldAlert,
  Sun,
  Moon,
  Users,
  AlertTriangle,
} from 'lucide-react';

import { opsApi } from '@/lib/api';
import { useTheme } from '@/context/ThemeContext';
import { formatDate, formatMoney } from '@/lib/format';

import Card from '@/components/ui/Card';
import StatCard from '@/components/ui/StatCard';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Tabs from '@/components/ui/Tabs';
import Alert from '@/components/ui/Alert';
import Pagination from '@/components/ui/Pagination';
import { SkeletonCards, SkeletonTable } from '@/components/ui/Skeleton';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatUptime(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

export default function OpsMonitorPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();

  const [operator, setOperator] = useState(null);
  const [tab, setTab] = useState('overview');
  const [snapshot, setSnapshot] = useState(null);
  const [users, setUsers] = useState([]);
  const [userPagination, setUserPagination] = useState(null);
  const [userPage, setUserPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [logs, setLogs] = useState([]);
  const [entityFilter, setEntityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => {
      const trimmed = search.trim();
      setUserPage(1);
      setDebouncedSearch(trimmed.length >= 2 || trimmed.length === 0 ? trimmed : '');
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadAll = useCallback(
    async ({ silent = false } = {}) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');

      try {
        const meRes = await opsApi.me();
        setOperator(meRes.data);

        const [monRes, usersRes, logsRes] = await Promise.all([
          opsApi.monitoring(),
          opsApi.users(
            { page: userPage, limit: 15, ...(debouncedSearch ? { q: debouncedSearch } : {}) },
            { signal: ctrl.signal }
          ),
          opsApi.auditLogs({
            page: 1,
            limit: 25,
            ...(entityFilter ? { entityType: entityFilter } : {}),
          }),
        ]);

        setSnapshot(monRes.data);
        setUsers(usersRes.data?.users || []);
        setUserPagination(usersRes.data?.pagination || null);
        setLogs(logsRes.data?.logs || []);
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.status === 401 || err.status === 503) {
          router.replace('/ops/login');
          return;
        }
        setError(err.message || 'Could not load monitoring snapshot.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [userPage, debouncedSearch, entityFilter, router]
  );

  useEffect(() => {
    loadAll();
    return () => abortRef.current?.abort();
  }, [loadAll]);

  async function handleLogout() {
    try {
      await opsApi.logout();
    } catch {
      // ignore
    }
    router.replace('/ops/login');
  }

  const runtime = snapshot?.runtime || {};
  const db = snapshot?.database || {};
  const redis = snapshot?.redis || {};
  const queues = snapshot?.queues || {};
  const overview = snapshot?.overview || {};
  const uStats = overview.users || {};
  const invStats = overview.invoices || {};
  const payStats = overview.payments || [];
  const failedDeliveries = snapshot?.failedDeliveries || [];
  const recentPayments = snapshot?.recentPayments || [];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Isolated Operations Topbar */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center">
              <ShieldAlert size={15} />
            </span>
            <div>
              <span className="text-sm font-semibold text-foreground">InvoiceForge Ops</span>
              {operator?.username && (
                <Badge variant="default" className="ml-2">
                  {operator.username}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadAll({ silent: true })}
              disabled={refreshing || loading}
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </Button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <Button type="button" variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut size={13} /> Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main id="ops-main-content" tabIndex={-1} className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Server &amp; Platform Monitoring
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Independent server-side operations view across infrastructure, queues, emails, payments, and user accounts.
            </p>
          </div>
          {snapshot?.checkedAt && (
            <span className="text-xs text-muted-foreground tabular-nums">
              Last sampled: {formatDate(snapshot.checkedAt)}
            </span>
          )}
        </div>

        {error && <Alert variant="danger">{error}</Alert>}

        {loading && !snapshot ? (
          <div className="space-y-6">
            <SkeletonCards count={4} />
            <SkeletonTable rows={6} cols={4} />
          </div>
        ) : (
          <>
            {/* Infrastructure Telemetry Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="PostgreSQL"
                value={db.ok ? `${db.latencyMs} ms` : 'Error'}
                icon={<Database size={16} />}
                variant={db.ok ? 'success' : 'danger'}
                trend={
                  db.ok
                    ? `${formatBytes(db.sizeBytes)} • ${db.activeConnections} connections`
                    : db.error || 'Database unreachable'
                }
              />
              <StatCard
                title="Redis & Queues"
                value={redis.configured ? redis.status : 'Inline Mode'}
                icon={<Activity size={16} />}
                variant={
                  !redis.configured ? 'default' : redis.status === 'ok' ? 'success' : 'danger'
                }
                trend={
                  queues.mode === 'bullmq' && queues.queues
                    ? `Emails waiting: ${queues.queues.invoiceEmails?.waiting || 0} • Failed: ${
                        (queues.queues.invoiceEmails?.failed || 0) +
                        (queues.queues.paymentNotifications?.failed || 0)
                      }`
                    : 'Direct inline email execution'
                }
              />
              <StatCard
                title="Node Runtime"
                value={formatUptime(runtime.uptimeSeconds)}
                icon={<Server size={16} />}
                trend={`${runtime.nodeVersion || ''} • RSS ${runtime.memoryMb?.rss || 0} MB (Heap ${
                  runtime.memoryMb?.heapUsed || 0
                } MB)`}
              />
              <StatCard
                title="Platform Users"
                value={String(uStats.active || 0)}
                icon={<Users size={16} />}
                trend={`${uStats.active30d || 0} active (30d) • ${uStats.pendingDeletion || 0} pending deletion`}
              />
            </div>

            <Tabs
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'overview', label: 'System Overview' },
                { value: 'users', label: `Users (${userPagination?.total ?? uStats.total ?? 0})` },
                {
                  value: 'deliveries',
                  label: `Deliveries & Payments (${failedDeliveries.length} failed)`,
                },
                { value: 'audit', label: 'Audit Trail' },
              ]}
            />

            {tab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <h2 className="text-sm font-semibold text-foreground mb-3">
                    Invoices Across Platform ({invStats.total || 0})
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                    {['DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED'].map((status) => (
                      <div key={status} className="rounded-lg border border-border p-3 bg-muted/20">
                        <Badge status={status} />
                        <p className="mt-2 text-lg font-semibold text-foreground tabular-nums">
                          {invStats[status] || 0}
                        </p>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card>
                  <h2 className="text-sm font-semibold text-foreground mb-3">
                    Payment Volume by Provider &amp; Status
                  </h2>
                  {payStats.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-border text-sm">
                      {payStats.map((row, idx) => (
                        <div key={idx} className="py-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{row.provider}</span>
                            <Badge variant={row.status === 'SUCCESS' ? 'success' : 'secondary'}>
                              {row.status}
                            </Badge>
                            <span className="text-xs text-muted-foreground">({row.count})</span>
                          </div>
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatMoney(row.volume, row.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {failedDeliveries.length > 0 && (
                  <Card className="lg:col-span-2 border-red-200 dark:border-red-900">
                    <div className="flex items-center gap-2 text-red-700 dark:text-red-400 mb-3">
                      <AlertTriangle size={16} />
                      <h2 className="text-sm font-semibold">Recent Failed Email Deliveries</h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                            <th className="py-2 pr-4">Invoice</th>
                            <th className="py-2 pr-4">Owner</th>
                            <th className="py-2 pr-4">Recipient</th>
                            <th className="py-2 pr-4">Amount</th>
                            <th className="py-2">Updated</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {failedDeliveries.map((f) => (
                            <tr key={f.id}>
                              <td className="py-2 pr-4 font-medium">{f.invoice_number}</td>
                              <td className="py-2 pr-4 text-xs text-muted-foreground">{f.owner_email}</td>
                              <td className="py-2 pr-4 text-xs text-muted-foreground">{f.client_email || '—'}</td>
                              <td className="py-2 pr-4 tabular-nums">{formatMoney(f.total_amount, f.currency)}</td>
                              <td className="py-2 text-xs text-muted-foreground">{formatDate(f.updated_at)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </div>
            )}

            {tab === 'users' && (
              <Card>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <h2 className="text-sm font-semibold text-foreground">Registered Accounts</h2>
                  <div className="w-full sm:w-72">
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search email or name…"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                        <th className="py-2.5 pr-4">User</th>
                        <th className="py-2.5 pr-4">Status</th>
                        <th className="py-2.5 pr-4">Auth / 2FA</th>
                        <th className="py-2.5 pr-4 text-right">Invoices</th>
                        <th className="py-2.5">Last Login</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 pr-4">
                            <p className="font-medium text-foreground">{u.email}</p>
                            <p className="text-xs text-muted-foreground">
                              {[u.first_name, u.last_name].filter(Boolean).join(' ') || 'No name'}
                            </p>
                          </td>
                          <td className="py-3 pr-4">
                            <Badge variant={u.deleted_at ? 'warning' : 'success'}>
                              {u.deleted_at ? 'Scheduled Deletion' : 'Active'}
                            </Badge>
                          </td>
                          <td className="py-3 pr-4 text-xs text-muted-foreground">
                            {u.auth_provider} {u.two_factor_enabled ? '· 2FA on' : ''}
                          </td>
                          <td className="py-3 pr-4 text-right tabular-nums">{u.invoice_count}</td>
                          <td className="py-3 text-xs text-muted-foreground">
                            {u.last_login_at ? formatDate(u.last_login_at) : 'Never'}
                          </td>
                        </tr>
                      ))}
                      {users.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-muted-foreground">
                            No users match your search.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {userPagination && (
                  <div className="mt-4">
                    <Pagination pagination={userPagination} onPageChange={(p) => setUserPage(p)} />
                  </div>
                )}
              </Card>
            )}

            {tab === 'deliveries' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <h2 className="text-sm font-semibold text-foreground mb-3">
                    Failed Email Deliveries ({failedDeliveries.length})
                  </h2>
                  {failedDeliveries.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No failed invoice emails recorded.</p>
                  ) : (
                    <div className="divide-y divide-border text-sm">
                      {failedDeliveries.map((f) => (
                        <div key={f.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="font-medium text-foreground">{f.invoice_number}</p>
                            <p className="text-xs text-muted-foreground">
                              To {f.client_email || 'unknown'} · Owner {f.owner_email}
                            </p>
                          </div>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatDate(f.updated_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card>
                  <h2 className="text-sm font-semibold text-foreground mb-3">
                    Recent Payment Events
                  </h2>
                  {recentPayments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-border text-sm">
                      {recentPayments.map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-foreground">
                                {p.invoice_number || 'Invoice'}
                              </span>
                              <Badge variant={p.status === 'SUCCESS' ? 'success' : 'secondary'}>
                                {p.provider} · {p.status}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {p.method} · {formatDate(p.created_at)}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {formatMoney(p.amount, p.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}

            {tab === 'audit' && (
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2 className="text-sm font-semibold text-foreground">Platform Audit Log</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {['', 'INVOICE', 'PAYMENT', 'CLIENT', 'USER'].map((et) => (
                      <Button
                        key={et || 'ALL'}
                        size="sm"
                        variant={entityFilter === et ? 'default' : 'outline'}
                        onClick={() => setEntityFilter(et)}
                      >
                        {et || 'All'}
                      </Button>
                    ))}
                  </div>
                </div>

                {logs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No audit events recorded yet.</p>
                ) : (
                  <div className="divide-y divide-border text-xs">
                    {logs.map((log) => (
                      <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{log.entity_type}</Badge>
                          <span className="font-medium text-foreground">{log.action}</span>
                          <span className="text-muted-foreground">
                            by {log.actor_email || 'Server Ops / System'}
                          </span>
                        </div>
                        <span className="text-muted-foreground tabular-nums">
                          {formatDate(log.created_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </main>
    </div>
  );
}
