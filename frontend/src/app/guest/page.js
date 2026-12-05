'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Sun, Moon, ArrowLeft, Plus, Trash2, Download, Eye, RotateCcw } from 'lucide-react';

import { guestApi } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { SUPPORTED_CURRENCIES } from '@/lib/regions';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';

import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Textarea from '@/components/ui/Textarea';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import Modal from '@/components/ui/Modal';
import InvoicePreview from '@/components/invoice/InvoicePreview';

function toMinorUnits(value) {
  const n = parseFloat(value);
  if (Number.isNaN(n)) return 0;
  return Math.round(n * 100);
}

function defaultDueIso() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 14);
  return d.toISOString().slice(0, 10);
}

export default function GuestInvoicePage() {
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();

  const [type, setType] = useState('SERVICE');
  const [template, setTemplate] = useState('CLASSIC');
  const [currency, setCurrency] = useState('USD');
  const [invoiceNumber, setInvoiceNumber] = useState('INV-001');
  const [dueDate, setDueDate] = useState(defaultDueIso);

  const [businessName, setBusinessName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');

  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAddress, setClientAddress] = useState('');

  const [taxMode, setTaxMode] = useState('PERCENT'); // 'PERCENT' | 'FIXED'
  const [taxInput, setTaxInput] = useState('');
  const [discountInput, setDiscountInput] = useState('');
  const [notes, setNotes] = useState('');

  const [items, setItems] = useState([{ description: '', quantity: '1', unitPrice: '' }]);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const { subtotalCents, taxCents, discountCents, totalCents } = useMemo(() => {
    const subtotal = items.reduce((acc, item) => {
      const qty = parseInt(item.quantity, 10) || 0;
      return acc + qty * toMinorUnits(item.unitPrice);
    }, 0);
    const discount = Math.min(subtotal, Math.max(0, toMinorUnits(discountInput)));
    const taxable = Math.max(0, subtotal - discount);
    const rawTax = parseFloat(taxInput);
    const tax =
      Number.isFinite(rawTax) && rawTax > 0
        ? taxMode === 'PERCENT'
          ? Math.round((taxable * rawTax) / 100)
          : toMinorUnits(taxInput)
        : 0;
    return {
      subtotalCents: subtotal,
      taxCents: tax,
      discountCents: discount,
      totalCents: Math.max(0, subtotal - discount + tax),
    };
  }, [items, taxInput, taxMode, discountInput]);

  const previewData = useMemo(
    () => ({
      business:
        businessName.trim() || businessEmail.trim() || template !== 'CLASSIC'
          ? {
              business_name: businessName.trim() || 'Your Business',
              business_email: businessEmail.trim() || null,
              invoice_template: template,
            }
          : null,
      meta: {
        invoiceNumber: invoiceNumber.trim() || 'INV-001',
        type,
        template,
        status: 'DRAFT',
        issueDate: new Date().toISOString().slice(0, 10),
        dueDate: dueDate || null,
      },
      client: {
        name: clientName,
        email: clientEmail,
        billingAddress: clientAddress,
      },
      items: items.map((it) => {
        const qty = parseInt(it.quantity, 10) || 0;
        const unitPriceCents = toMinorUnits(it.unitPrice);
        return {
          description: it.description,
          quantity: it.quantity || '0',
          unitPriceCents,
          lineTotalCents: qty * unitPriceCents,
        };
      }),
      totals: {
        subtotal: subtotalCents,
        discountAmount: discountCents,
        taxAmount: taxCents,
        shipping: 0,
        handling: 0,
        total: totalCents,
      },
      currency,
      taxType: taxMode === 'PERCENT' && taxCents > 0 ? 'TAX' : 'NONE',
      taxRate: taxMode === 'PERCENT' ? parseFloat(taxInput) || 0 : 0,
      notes: notes.trim() || null,
    }),
    [
      businessName,
      businessEmail,
      invoiceNumber,
      type,
      template,
      dueDate,
      clientName,
      clientEmail,
      clientAddress,
      items,
      subtotalCents,
      discountCents,
      taxCents,
      totalCents,
      currency,
      taxMode,
      taxInput,
      notes,
    ]
  );

  function updateItem(index, field, value) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  }

  function addItem() {
    setItems((prev) => [...prev, { description: '', quantity: '1', unitPrice: '' }]);
  }

  function removeItem(index) {
    setItems((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== index)));
  }

  function fillSample() {
    setBusinessName('Northbridge Design');
    setBusinessEmail('billing@example.com');
    setInvoiceNumber('INV-2026-01');
    setClientName('Example Client Co.');
    setClientEmail('accounts@example.com');
    setClientAddress('410 Townsend St, San Francisco, CA');
    setItems([
      { description: 'Website interface design', quantity: '1', unitPrice: '1200' },
      { description: 'Frontend implementation', quantity: '8', unitPrice: '95' },
    ]);
    setTaxMode('PERCENT');
    setTaxInput('10');
    setDiscountInput('');
    setNotes('Thank you for your business.');
    setError('');
  }

  function resetForm() {
    setBusinessName('');
    setBusinessEmail('');
    setInvoiceNumber('INV-001');
    setDueDate(defaultDueIso());
    setClientName('');
    setClientEmail('');
    setClientAddress('');
    setItems([{ description: '', quantity: '1', unitPrice: '' }]);
    setTaxInput('');
    setDiscountInput('');
    setNotes('');
    setError('');
  }

  function validate() {
    if (!clientName.trim()) return 'Client name is required.';
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item.description.trim()) return `Item ${i + 1}: description is required.`;
      const qty = parseInt(item.quantity, 10);
      if (!Number.isFinite(qty) || qty <= 0) return `Item ${i + 1}: quantity must be greater than 0.`;
    }
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    const payload = {
      type,
      template,
      invoice_number: invoiceNumber.trim() || undefined,
      business_name: businessName.trim() || undefined,
      business_email: businessEmail.trim() || undefined,
      client_name: clientName.trim(),
      client_email: clientEmail.trim() || undefined,
      client_address: clientAddress.trim() || undefined,
      currency,
      due_date: dueDate || undefined,
      tax_amount: taxCents,
      discount_amount: discountCents,
      notes: notes.trim() || undefined,
      items: items.map((item) => ({
        description: item.description.trim(),
        quantity: parseInt(item.quantity, 10),
        unit_price: toMinorUnits(item.unitPrice),
      })),
    };

    setSubmitting(true);
    try {
      const blob = await guestApi.createInvoice(payload);
      const url = URL.createObjectURL(blob);
      const safeName = (clientName.trim() || 'invoice').replace(/[^a-zA-Z0-9]+/g, '-');
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoice-${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success('Invoice PDF downloaded.');
    } catch (err) {
      if (err.status === 429) {
        setError('You have generated several invoices recently. Please wait a moment and try again.');
      } else {
        setError(err.message || 'Could not generate the invoice.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-3 focus:py-2 focus:rounded-md focus:bg-primary focus:text-primary-foreground focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 h-14 border-b border-border bg-card/90 backdrop-blur">
        <Link href="/" className="flex items-center" aria-label="InvoiceForge home">
          <span className="font-bold text-base tracking-tight text-foreground">InvoiceForge</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/register">Get Started</Link>
          </Button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft size={14} /> Back to home
            </Link>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
              Quick Invoice PDF Generator
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Build an invoice with live preview and download a printable PDF right away — no account required.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={fillSample}>
              Fill sample
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* ── Left Editor Form ── */}
          <div className="lg:col-span-7 space-y-5">
            <Card className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                <Select
                  label="Type"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  options={[
                    { value: 'SERVICE', label: 'Service' },
                    { value: 'PRODUCT', label: 'Product' },
                  ]}
                />
                <Select
                  label="Template"
                  value={template}
                  onValueChange={(v) => setTemplate(v)}
                  options={[
                    { value: 'CLASSIC', label: 'Classic' },
                    { value: 'MODERN', label: 'Modern' },
                    { value: 'MINIMAL', label: 'Minimal' },
                  ]}
                />
                <Select
                  label="Currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  options={SUPPORTED_CURRENCIES.map((c) => ({ value: c, label: c }))}
                />
                <Input
                  label="Invoice #"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="INV-001"
                />
                <Input
                  label="Due Date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>

              <div className="border-t border-border pt-4 space-y-3">
                <h2 className="text-sm font-semibold text-foreground">From (Optional)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Input
                    label="Your Name or Business"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Northbridge Design"
                  />
                  <Input
                    label="Your Email"
                    type="email"
                    value={businessEmail}
                    onChange={(e) => setBusinessEmail(e.target.value)}
                    placeholder="you@studio.com"
                  />
                </div>
              </div>

              <div className="border-t border-border pt-4 space-y-3">
                <h2 className="text-sm font-semibold text-foreground">Bill To</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Input
                    label="Client Name"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Acme Corp"
                    required
                  />
                  <Input
                    label="Client Email"
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="billing@acme.com"
                  />
                </div>
                <Textarea
                  label="Client Address"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="123 Market St, Suite 400"
                  rows={2}
                />
              </div>
            </Card>

            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Line Items</h2>
                <Button type="button" variant="secondary" size="sm" onClick={addItem}>
                  <Plus size={14} /> Add item
                </Button>
              </div>

              <div className="hidden sm:grid grid-cols-12 gap-2 px-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                <span className="col-span-5">Description</span>
                <span className="col-span-2">Qty</span>
                <span className="col-span-2">Price</span>
                <span className="col-span-2 text-right">Amount</span>
                <span className="col-span-1" />
              </div>

              <div className="space-y-2.5">
                {items.map((item, index) => {
                  const rowTotal = (parseInt(item.quantity, 10) || 0) * toMinorUnits(item.unitPrice);
                  return (
                    <div key={index} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-12 sm:col-span-5">
                        <Input
                          value={item.description}
                          onChange={(e) => updateItem(index, 'description', e.target.value)}
                          placeholder="Service or item description"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <Input
                          type="number"
                          min="1"
                          step="1"
                          value={item.quantity}
                          onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                          placeholder="Qty"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitPrice}
                          onChange={(e) => updateItem(index, 'unitPrice', e.target.value)}
                          placeholder="0.00"
                        />
                      </div>
                      <div className="col-span-3 sm:col-span-2 text-right text-xs font-medium text-foreground tabular-nums">
                        {formatMoney(rowTotal, currency)}
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeItem(index)}
                          disabled={items.length === 1}
                          className="p-1.5 rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-30 disabled:pointer-events-none transition-colors"
                          title="Remove item"
                          aria-label="Remove item"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="space-y-4">
              <h2 className="text-sm font-semibold text-foreground">Taxes, Discount &amp; Notes</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <Select
                  label="Tax Calculation"
                  value={taxMode}
                  onValueChange={(v) => setTaxMode(v)}
                  options={[
                    { value: 'PERCENT', label: 'Percentage (%)' },
                    { value: 'FIXED', label: `Fixed (${currency})` },
                  ]}
                />
                <Input
                  label={taxMode === 'PERCENT' ? 'Tax Rate (%)' : `Tax Amount (${currency})`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={taxInput}
                  onChange={(e) => setTaxInput(e.target.value)}
                  placeholder="0"
                />
                <Input
                  label={`Discount (${currency})`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <Textarea
                label="Notes (Optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Payment instructions or a thank-you note."
                rows={2}
              />
            </Card>

            {error && <Alert variant="error">{error}</Alert>}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                className="lg:hidden"
                onClick={() => setShowPreview(true)}
              >
                <Eye className="h-4 w-4" /> Preview
              </Button>
              <Button type="submit" disabled={submitting} className="w-full sm:w-auto lg:w-full">
                {submitting ? (
                  <span className="flex items-center gap-2 justify-center">
                    <Spinner size={15} /> Generating PDF…
                  </span>
                ) : (
                  <>
                    <Download className="h-4 w-4" /> Download Invoice PDF
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* ── Right Live Preview Column (desktop) ── */}
          <div className="hidden lg:block lg:col-span-5">
            <div className="lg:sticky lg:top-20 space-y-3">
              <div className="text-xs font-medium text-muted-foreground flex items-center justify-between px-0.5">
                <span>Live PDF Preview</span>
                <span className="tabular-nums font-semibold text-foreground">
                  Total: {formatMoney(totalCents, currency)}
                </span>
              </div>
              <InvoicePreview {...previewData} />
            </div>
          </div>
        </form>

        <div className="rounded-lg border border-border bg-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-foreground">
            Need saved clients, recurring billing, email reminders, or Excel reports?
          </p>
          <Link href="/register" className="text-xs font-medium text-primary hover:underline shrink-0">
            Create a free workspace →
          </Link>
        </div>
      </main>

      <Modal
        open={showPreview}
        onClose={() => setShowPreview(false)}
        title="Invoice Preview"
        size="3xl"
        footer={
          <Button type="button" onClick={() => setShowPreview(false)}>
            Close
          </Button>
        }
      >
        <div className="-mx-2">
          <InvoicePreview {...previewData} />
        </div>
      </Modal>
    </div>
  );
}
