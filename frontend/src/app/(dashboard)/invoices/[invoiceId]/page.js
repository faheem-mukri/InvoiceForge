'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import {
  ArrowLeft,
  Send,
  CheckCircle2,
  FileDown,
  Edit3,
  MoreHorizontal,
  Mail,
  Bell,
  Copy,
  Archive,
  Ban,
  Trash2,
  ExternalLink,
  CreditCard,
} from 'lucide-react';

import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { invoiceApi, paymentApi } from '@/lib/api';
import { formatMoney, formatDate } from '@/lib/format';

import Badge from '@/components/ui/Badge';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import InvoicePreview from '@/components/invoice/InvoicePreview';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/DropdownMenu';
import Skeleton, { SkeletonText } from '@/components/ui/Skeleton';

export default function InvoiceDetailPage() {
  const { token, loading: authLoading } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const params = useParams();
  const invoiceId = params?.invoiceId;

  const [invoice, setInvoice] = useState(null);
  const [items, setItems] = useState([]);
  const [payment, setPayment] = useState(null);
  const [business, setBusiness] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [acting, setActing] = useState(null);
  const [confirmPaid, setConfirmPaid] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [checkoutLink, setCheckoutLink] = useState(null);

  const load = useCallback(async () => {
    if (!token || !invoiceId) return;
    setLoading(true);
    setLoadError('');
    try {
      const res = await invoiceApi.get(token, invoiceId);
      setInvoice(res.data?.invoice || null);
      setItems(res.data?.items || []);
      setPayment(res.data?.payment || null);
      setBusiness(res.data?.business || null);
    } catch (err) {
      if (err.status === 401) {
        router.replace('/login');
        return;
      }
      setLoadError(err.message || 'Could not load invoice.');
    } finally {
      setLoading(false);
    }
  }, [token, invoiceId, router]);

  useEffect(() => {
    if (authLoading) return;
    if (!token) {
      router.replace('/login');
      return;
    }
    load();
  }, [authLoading, token, load, router]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('paid') === '1') {
      toast.success('Payment received. The status will update shortly.');
      window.history.replaceState({}, '', window.location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function describeEmailResult(data, fallbackSuccess) {
    if (data?.emailed) {
      toast.success(fallbackSuccess);
      return;
    }
    const reason = data?.emailReason;
    if (reason === 'NO_RECIPIENT') {
      toast.info('Done. Add a client email to send the PDF automatically, or download it manually.');
    } else if (reason === 'SMTP_NOT_CONFIGURED' || reason === 'EMAIL_NOT_CONFIGURED') {
      toast.info('Done. Email delivery is not configured on the server — download and share the PDF manually.');
    } else if (reason) {
      toast.error(`Saved, but the email could not be delivered: ${reason}`);
    } else {
      toast.success(fallbackSuccess);
    }
  }

  async function handleSend() {
    setActing('send');
    try {
      const res = await invoiceApi.send(token, invoiceId);
      describeEmailResult(res.data, 'Invoice sent and emailed to the client.');
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not send invoice.');
    } finally {
      setActing(null);
    }
  }

  async function handleMarkPaid() {
    setActing('paid');
    try {
      await invoiceApi.markPaid(token, invoiceId);
      toast.success('Invoice marked as paid.');
      setConfirmPaid(false);
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not mark invoice as paid.');
    } finally {
      setActing(null);
    }
  }

  async function handleDownloadPdf() {
    setActing('pdf');
    try {
      const blob = await invoiceApi.pdf(token, invoiceId);
      const url = URL.createObjectURL(blob);
      const safeName = String(invoice?.invoice_number || 'invoice').replace(/[^\w.-]+/g, '-');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      toast.error(err.message || 'Could not generate PDF.');
    } finally {
      setActing(null);
    }
  }

  async function handleResend() {
    setActing('resend');
    try {
      const res = await invoiceApi.resend(token, invoiceId);
      describeEmailResult(res.data, 'Invoice resent to the client.');
    } catch (err) {
      toast.error(err.message || 'Could not resend invoice.');
    } finally {
      setActing(null);
    }
  }

  async function handleDuplicate() {
    setActing('duplicate');
    try {
      const res = await invoiceApi.duplicate(token, invoiceId);
      toast.success('Invoice duplicated.');
      router.push(`/invoices/${res.data.invoiceId}`);
    } catch (err) {
      toast.error(err.message || 'Could not duplicate invoice.');
      setActing(null);
    }
  }

  async function handleRemind() {
    setActing('remind');
    try {
      const res = await invoiceApi.remind(token, invoiceId);
      describeEmailResult(res.data, 'Payment reminder sent to the client.');
    } catch (err) {
      toast.error(err.message || 'Could not send reminder.');
    } finally {
      setActing(null);
    }
  }

  async function handleCancel() {
    setActing('cancel');
    try {
      await invoiceApi.cancel(token, invoiceId);
      toast.success('Invoice cancelled.');
      setConfirmCancel(false);
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not cancel invoice.');
    } finally {
      setActing(null);
    }
  }

  async function handleArchiveToggle() {
    setActing('archive');
    try {
      if (invoice?.archived_at) {
        await invoiceApi.unarchive(token, invoiceId);
        toast.success('Invoice restored from archive.');
      } else {
        await invoiceApi.archive(token, invoiceId);
        toast.success('Invoice archived.');
      }
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not update archive status.');
    } finally {
      setActing(null);
    }
  }

  async function handleGatewayCheckout(gateway) {
    setActing(`checkout-${gateway}`);
    try {
      let res;
      if (gateway === 'ONLINE') {
        res = await paymentApi.checkout(token, invoiceId);
      } else if (gateway === 'RAZORPAY') {
        res = await paymentApi.razorpayCheckout(token, invoiceId);
      } else if (gateway === 'PAYPAL') {
        res = await paymentApi.paypalCheckout(token, invoiceId);
      }
      const url = res?.data?.url;
      if (!url) {
        toast.error('Checkout link was not returned by the payment provider.');
        return;
      }
      setCheckoutLink({ gateway, url });
      toast.success('Hosted checkout link created.');
    } catch (err) {
      toast.error(err.message || 'Could not create hosted checkout session.');
    } finally {
      setActing(null);
    }
  }

  async function handleCopyCheckoutUrl() {
    if (!checkoutLink?.url || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(checkoutLink.url);
      toast.success('Checkout link copied.');
    } catch {
      toast.error('Could not copy link automatically.');
    }
  }

  async function handleDelete() {
    setActing('delete');
    try {
      await invoiceApi.remove(token, invoiceId);
      toast.success('Invoice deleted.');
      router.push('/invoices');
    } catch (err) {
      toast.error(err.message || 'Could not delete invoice.');
      setActing(null);
      setConfirmDelete(false);
    }
  }

  const previewProps = useMemo(() => {
    if (!invoice) return null;
    return {
      business,
      meta: {
        invoiceNumber: invoice.invoice_number,
        type: invoice.type,
        status: invoice.status,
        issueDate: invoice.issue_date,
        dueDate: invoice.due_date,
        paymentMethod: invoice.payment_method,
        paymentTerms: invoice.payment_terms,
      },
      client: {
        name: invoice.client_name,
        company: invoice.client_company,
        email: invoice.client_email,
        phone: invoice.client_phone,
        billingAddress: invoice.client_address,
        shippingAddress: invoice.shipping_address,
      },
      items: items.map((it) => ({
        description: it.description,
        quantity: it.quantity,
        unit: it.unit,
        unitPriceCents: it.unit_price,
        lineTotalCents: it.total_price,
      })),
      totals: {
        subtotal: invoice.subtotal,
        discountAmount: invoice.discount_amount,
        taxAmount: invoice.tax_amount,
        shipping: invoice.shipping_amount,
        handling: invoice.handling_amount,
        total: invoice.total_amount,
      },
      currency: invoice.currency,
      taxType: invoice.tax_type,
      taxRate: invoice.tax_rate,
      notes: invoice.notes,
      terms: invoice.terms,
      paymentDetails: invoice.payment_details,
    };
  }, [invoice, items, business]);

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="space-y-2.5">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-7 w-48" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 space-y-6">
            <SkeletonText lines={5} />
            <SkeletonText lines={4} />
          </Card>
          <Card className="space-y-4">
            <SkeletonText lines={4} />
          </Card>
        </div>
      </div>
    );
  }

  if (loadError && !invoice) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <Alert variant="error">{loadError}</Alert>
        <Button asChild variant="secondary" size="sm">
          <Link href="/invoices">Back to invoices</Link>
        </Button>
      </div>
    );
  }

  if (!invoice || !previewProps) return null;

  const status = invoice.status;
  const canSend = status === 'DRAFT';
  const canEdit = status === 'DRAFT';
  const canMarkPaid = status === 'SENT' || status === 'OVERDUE';
  const canCancel = status === 'DRAFT' || status === 'SENT' || status === 'OVERDUE';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header bar with clear primary vs secondary action hierarchy */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/invoices"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to invoices
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-semibold text-foreground font-mono">
              {invoice.invoice_number}
            </h1>
            <Badge status={status} />
            {invoice.archived_at && <Badge variant="secondary">Archived</Badge>}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground capitalize">
            {String(invoice.type || '').toLowerCase()} invoice · {invoice.client_name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <Button asChild variant="outline" size="sm" disabled={acting !== null}>
              <Link href={`/invoices/${invoiceId}/edit`}>
                <Edit3 className="h-3.5 w-3.5" /> Edit
              </Link>
            </Button>
          )}

          {canSend && (
            <Button size="sm" onClick={handleSend} disabled={acting !== null}>
              {acting === 'send' ? (
                <>
                  <Spinner size={14} /> Sending…
                </>
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" /> Send Invoice
                </>
              )}
            </Button>
          )}

          {canMarkPaid && (
            <Button size="sm" onClick={() => setConfirmPaid(true)} disabled={acting !== null}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Mark as Paid
            </Button>
          )}

          <Button variant="secondary" size="sm" onClick={handleDownloadPdf} disabled={acting !== null}>
            {acting === 'pdf' ? (
              <>
                <Spinner size={14} /> Preparing…
              </>
            ) : (
              <>
                <FileDown className="h-3.5 w-3.5" /> Download PDF
              </>
            )}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={acting !== null} aria-label="More invoice actions">
                <MoreHorizontal className="h-4 w-4" />
                <span className="hidden sm:inline">More</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {canMarkPaid && (
                <>
                  <DropdownMenuItem onSelect={handleResend}>
                    <Mail className="h-3.5 w-3.5" /> Resend Email
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={handleRemind}>
                    <Bell className="h-3.5 w-3.5" /> Send Reminder
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem onSelect={handleDuplicate}>
                <Copy className="h-3.5 w-3.5" /> Duplicate Invoice
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={handleArchiveToggle}>
                <Archive className="h-3.5 w-3.5" />
                {invoice.archived_at ? 'Restore from Archive' : 'Archive Invoice'}
              </DropdownMenuItem>
              {(canCancel || true) && <DropdownMenuSeparator />}
              {canCancel && (
                <DropdownMenuItem onSelect={() => setConfirmCancel(true)}>
                  <Ban className="h-3.5 w-3.5" /> Cancel Invoice
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onSelect={() => setConfirmDelete(true)}
                className="text-destructive focus:bg-destructive/10 focus:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete Invoice
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Main layout: Printable invoice document + Payment/Status sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2">
          <InvoicePreview {...previewProps} />
        </div>

        <div className="space-y-4 lg:sticky lg:top-4">
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Payment &amp; Status</h2>
              <Badge status={status} />
            </div>

            <div className="space-y-2 text-xs border-t border-border pt-3 tabular-nums">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Amount</span>
                <span className="font-semibold text-foreground">
                  {formatMoney(invoice.total_amount, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Issued</span>
                <span className="text-foreground">{formatDate(invoice.issue_date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Due Date</span>
                <span className="text-foreground">{formatDate(invoice.due_date)}</span>
              </div>
              {invoice.paid_at && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Paid Date</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                    {formatDate(invoice.paid_at)}
                  </span>
                </div>
              )}
              {invoice.payment_method && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Billed Method</span>
                  <span className="text-foreground">
                    {invoice.payment_method === 'ONLINE'
                      ? 'Stripe'
                      : invoice.payment_method.replace('_', ' ')}
                  </span>
                </div>
              )}
              {payment?.provider && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Settled Via</span>
                  <span className="text-foreground font-medium">{payment.provider}</span>
                </div>
              )}
            </div>

            {canMarkPaid && ['ONLINE', 'RAZORPAY', 'PAYPAL'].includes(invoice.payment_method) && (
              <div className="border-t border-border pt-3 space-y-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => handleGatewayCheckout(invoice.payment_method)}
                  disabled={acting !== null}
                >
                  {acting === `checkout-${invoice.payment_method}` ? (
                    <>
                      <Spinner size={14} /> Creating checkout…
                    </>
                  ) : (
                    <>
                      <CreditCard className="h-3.5 w-3.5" />
                      {invoice.payment_method === 'ONLINE'
                        ? 'Create Stripe Checkout'
                        : invoice.payment_method === 'RAZORPAY'
                          ? 'Create Razorpay Link'
                          : 'Create PayPal Checkout'}
                    </>
                  )}
                </Button>

                {checkoutLink?.url && (
                  <div className="rounded-lg border border-border bg-secondary/40 p-2.5 space-y-2">
                    <p className="text-[11px] font-medium text-foreground">
                      Hosted checkout ready
                    </p>
                    <p className="text-[11px] font-mono text-muted-foreground break-all line-clamp-2">
                      {checkoutLink.url}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1 h-7 text-xs"
                        onClick={handleCopyCheckoutUrl}
                      >
                        <Copy className="h-3 w-3" /> Copy
                      </Button>
                      <Button asChild size="sm" className="flex-1 h-7 text-xs">
                        <a href={checkoutLink.url} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-3 w-3" /> Open
                        </a>
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-border pt-3">
              <p className="text-xs text-muted-foreground leading-relaxed">
                This invoice is private to your account. Share it by emailing or downloading the PDF.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmPaid}
        onClose={() => setConfirmPaid(false)}
        onConfirm={handleMarkPaid}
        title="Mark invoice as paid?"
        description={
          <>
            This records a manual payment of{' '}
            <strong className="text-foreground">
              {formatMoney(invoice.total_amount, invoice.currency)}
            </strong>{' '}
            for {invoice.invoice_number}. This can&apos;t be undone.
          </>
        }
        confirmLabel="Mark as Paid"
        loading={acting === 'paid'}
      />

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={handleCancel}
        title="Cancel invoice?"
        description={`Invoice ${invoice.invoice_number} will be marked CANCELLED and can no longer be edited or paid.`}
        confirmLabel="Cancel Invoice"
        variant="danger"
        loading={acting === 'cancel'}
      />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        title="Delete invoice?"
        description={`Invoice ${invoice.invoice_number} will be removed from your list. This can't be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={acting === 'delete'}
      />
    </div>
  );
}
