'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  FileText,
  MoreHorizontal,
  Eye,
  Edit3,
  FileDown,
  Archive,
} from 'lucide-react';

import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { invoiceApi } from '@/lib/api';
import { formatMoney, formatDate } from '@/lib/format';

import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import EmptyState from '@/components/ui/EmptyState';
import Button from '@/components/ui/Button';
import Select from '@/components/ui/Select';
import Alert from '@/components/ui/Alert';
import Tabs from '@/components/ui/Tabs';
import Pagination from '@/components/ui/Pagination';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/DropdownMenu';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/Table';
import { SkeletonTable } from '@/components/ui/Skeleton';

const FILTERS = ['ALL', 'DRAFT', 'SENT', 'PAID', 'OVERDUE', 'CANCELLED'];

export default function InvoicesPage() {
  const { token, loading: authLoading } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [archivedOnly, setArchivedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [invoices, setInvoices] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  useEffect(() => {
    const t = setTimeout(() => {
      const trimmed = search.trim();
      setPage(1);
      setDebouncedSearch(trimmed.length >= 2 || trimmed.length === 0 ? trimmed : '');
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    if (!token) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (typeFilter) params.type = typeFilter;
      if (archivedOnly) params.archived = 'true';
      if (debouncedSearch) params.q = debouncedSearch;

      const res = await invoiceApi.list(token, params, { signal: ctrl.signal });
      setInvoices(res.data?.invoices || []);
      setPagination(res.data?.pagination || null);
    } catch (err) {
      if (err.name === 'AbortError') return;
      if (err.status === 401) {
        router.replace('/login');
        return;
      }
      setError(err.message || 'Could not load invoices.');
    } finally {
      setLoading(false);
    }
  }, [token, page, statusFilter, typeFilter, archivedOnly, debouncedSearch, router]);

  useEffect(() => {
    if (authLoading) return;
    if (!token) {
      router.replace('/login');
      return;
    }
    load();
  }, [authLoading, token, load, router]);

  const sortedInvoices = useMemo(() => {
    const list = [...invoices];
    if (sortBy === 'amount-desc') {
      list.sort((a, b) => (b.total_amount || 0) - (a.total_amount || 0));
    } else if (sortBy === 'amount-asc') {
      list.sort((a, b) => (a.total_amount || 0) - (b.total_amount || 0));
    } else if (sortBy === 'due-asc') {
      list.sort((a, b) => {
        const da = a.due_date ? new Date(a.due_date).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.due_date ? new Date(b.due_date).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      });
    } else if (sortBy === 'oldest') {
      list.reverse();
    }
    return list;
  }, [invoices, sortBy]);

  function changeFilter(next) {
    setPage(1);
    setStatusFilter(next);
  }

  async function downloadPdf(inv) {
    try {
      const blob = await invoiceApi.pdf(token, inv.id);
      const url = URL.createObjectURL(blob);
      const safeName = String(inv.invoice_number || 'invoice').replace(/[^\w.-]+/g, '-');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      toast.error(err.message || 'Could not download PDF.');
    }
  }

  async function toggleArchive(inv) {
    try {
      if (inv.archived_at) {
        await invoiceApi.unarchive(token, inv.id);
        toast.success('Invoice restored.');
      } else {
        await invoiceApi.archive(token, inv.id);
        toast.success('Invoice archived.');
      }
      load();
    } catch (err) {
      toast.error(err.message || 'Could not update archive status.');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invoices"
        description="Create, send, filter, and track every invoice."
        action={
          <Button asChild size="sm">
            <Link href="/invoices/new">
              <Plus className="h-3.5 w-3.5" />
              New Invoice
            </Link>
          </Button>
        }
      />

      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <Tabs
          tabs={FILTERS.map((f) => ({
            value: f,
            label: f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase(),
          }))}
          value={statusFilter}
          onChange={changeFilter}
        />

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="Search # or client…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-card pl-8 pr-3 py-1.5 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <Select
            aria-label="Filter by invoice type"
            value={typeFilter}
            onChange={(e) => {
              setPage(1);
              setTypeFilter(e.target.value);
            }}
            className="w-32"
            options={[
              { value: '', label: 'All types' },
              { value: 'SERVICE', label: 'Service' },
              { value: 'PRODUCT', label: 'Product' },
            ]}
          />

          <Select
            aria-label="Sort invoices"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-36"
            options={[
              { value: 'newest', label: 'Newest first' },
              { value: 'oldest', label: 'Oldest first' },
              { value: 'due-asc', label: 'Due soonest' },
              { value: 'amount-desc', label: 'Amount: High–Low' },
              { value: 'amount-asc', label: 'Amount: Low–High' },
            ]}
          />

          <Button
            type="button"
            size="md"
            variant={archivedOnly ? 'primary' : 'outline'}
            onClick={() => {
              setPage(1);
              setArchivedOnly((v) => !v);
            }}
          >
            <Archive className="h-3.5 w-3.5" />
            {archivedOnly ? 'Archived' : 'Active'}
          </Button>
        </div>
      </div>

      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <SkeletonTable rows={6} columns={6} />
      ) : sortedInvoices.length === 0 ? (
        <Card className="p-0">
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No invoices found"
            description={
              statusFilter === 'ALL'
                ? 'Create your first invoice to start tracking payments.'
                : `You have no ${statusFilter.toLowerCase()} invoices matching these filters.`
            }
            action={{ label: 'Create Invoice', href: '/invoices/new' }}
          />
        </Card>
      ) : (
        <>
          {/* Mobile card list */}
          <div className="sm:hidden space-y-2">
            {sortedInvoices.map((inv) => (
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

          {/* Desktop table */}
          <div className="hidden sm:block rounded-lg border border-border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Invoice</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead className="hidden md:table-cell">Type</TableHead>
                  <TableHead className="hidden sm:table-cell">Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="w-10 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedInvoices.map((inv) => {
                  const hasPdf = ['SENT', 'OVERDUE', 'PAID'].includes(inv.status);
                  return (
                    <TableRow
                      key={inv.id}
                      className="cursor-pointer"
                      onClick={() => router.push(`/invoices/${inv.id}`)}
                    >
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        <Link
                          href={`/invoices/${inv.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:text-primary"
                        >
                          {inv.invoice_number}
                        </Link>
                      </TableCell>
                      <TableCell className="font-medium text-foreground">{inv.client_name}</TableCell>
                      <TableCell className="text-muted-foreground hidden md:table-cell capitalize">
                        {String(inv.type || '').toLowerCase()}
                      </TableCell>
                      <TableCell className="text-muted-foreground hidden sm:table-cell tabular-nums">
                        {formatDate(inv.due_date)}
                      </TableCell>
                      <TableCell>
                        <Badge status={inv.status} />
                      </TableCell>
                      <TableCell className="text-right font-semibold text-foreground tabular-nums">
                        {formatMoney(inv.total_amount, inv.currency)}
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Invoice actions">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => router.push(`/invoices/${inv.id}`)}>
                              <Eye className="h-3.5 w-3.5" /> View details
                            </DropdownMenuItem>
                            {inv.status === 'DRAFT' && (
                              <DropdownMenuItem onSelect={() => router.push(`/invoices/${inv.id}/edit`)}>
                                <Edit3 className="h-3.5 w-3.5" /> Edit draft
                              </DropdownMenuItem>
                            )}
                            {hasPdf && (
                              <DropdownMenuItem onSelect={() => downloadPdf(inv)}>
                                <FileDown className="h-3.5 w-3.5" /> Download PDF
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => toggleArchive(inv)}>
                              <Archive className="h-3.5 w-3.5" />
                              {inv.archived_at ? 'Restore from archive' : 'Archive invoice'}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <Pagination pagination={pagination} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
