'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, Save } from 'lucide-react';

import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { invoiceApi, clientApi, businessApi, paymentSettingsApi, productApi } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { computeTotals, toMinorUnits } from '@/lib/pricing';

import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Textarea from '@/components/ui/Textarea';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';
import Modal from '@/components/ui/Modal';
import DatePicker from '@/components/ui/DatePicker';
import LineItemsSection from '@/components/invoice/LineItemsSection';
import PricingSummaryPanel from '@/components/invoice/PricingSummaryPanel';

const InvoicePreview = dynamic(() => import('@/components/invoice/InvoicePreview'), {
  ssr: false,
  loading: () => (
    <div className="py-12 flex justify-center">
      <Spinner size={24} />
    </div>
  ),
});

import { SUPPORTED_CURRENCIES } from '@/lib/regions';

function centsToInput(cents) {
  if (cents == null) return '';
  return (cents / 100).toFixed(2);
}

function blankItem() {
  return { description: '', quantity: '1', unit: '', unitPrice: '' };
}

function addDaysToIso(baseIso, days) {
  const start = baseIso ? new Date(`${String(baseIso).slice(0, 10)}T00:00:00.000Z`) : new Date();
  if (Number.isNaN(start.getTime())) return '';
  start.setUTCDate(start.getUTCDate() + days);
  return start.toISOString().slice(0, 10);
}

const DUE_PRESETS = [
  { label: 'Same day', days: 0, term: 'Due on receipt' },
  { label: 'Net 7', days: 7, term: 'Net 7' },
  { label: 'Net 15', days: 15, term: 'Net 15' },
  { label: 'Net 30', days: 30, term: 'Net 30' },
];

// `initial` is a normalized invoice object (edit mode) or null (create mode).
export default function InvoiceEditor({ mode = 'create', invoiceId, initial = null }) {
  const { token, loading: authLoading } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [business, setBusiness] = useState(null);
  const [clients, setClients] = useState([]);
  const [paySettings, setPaySettings] = useState(null);
  const [products, setProducts] = useState([]);
  const [ready, setReady] = useState(mode === 'create' ? false : true);

  // ── form state ──
  const [type, setType] = useState(initial?.type || 'SERVICE');
  const [invoiceNumber, setInvoiceNumber] = useState(initial?.invoice_number || '');
  const [currency, setCurrency] = useState(initial?.currency || 'USD');
  const [issueDate, setIssueDate] = useState(initial?.issue_date?.slice(0, 10) || '');
  const [dueDate, setDueDate] = useState(initial?.due_date?.slice(0, 10) || '');

  const [clientId, setClientId] = useState(initial?.client_id || '');
  const [clientName, setClientName] = useState(initial?.client_name || '');
  const [clientCompany, setClientCompany] = useState(initial?.client_company || '');
  const [clientEmail, setClientEmail] = useState(initial?.client_email || '');
  const [clientPhone, setClientPhone] = useState(initial?.client_phone || '');
  const [billingAddress, setBillingAddress] = useState(initial?.client_address || '');
  const [shippingAddress, setShippingAddress] = useState(initial?.shipping_address || '');

  const [items, setItems] = useState(
    initial?.items?.length
      ? initial.items.map((it) => ({
          description: it.description,
          quantity: String(it.quantity),
          unit: it.unit || '',
          unitPrice: centsToInput(it.unit_price),
        }))
      : [blankItem()]
  );

  const [discountType, setDiscountType] = useState(initial?.discount_type || 'NONE');
  const [discountValue, setDiscountValue] = useState(
    initial
      ? initial.discount_type === 'FIXED'
        ? centsToInput(Number(initial.discount_value))
        : String(initial.discount_value || '')
      : ''
  );
  const [taxType, setTaxType] = useState(initial?.tax_type || 'NONE');
  const [taxRate, setTaxRate] = useState(initial ? String(initial.tax_rate || '') : '');
  const [shipping, setShipping] = useState(centsToInput(initial?.shipping_amount) || '');
  const [handling, setHandling] = useState(centsToInput(initial?.handling_amount) || '');

  const [paymentMethod, setPaymentMethod] = useState(initial?.payment_method || '');
  const [paymentTerms, setPaymentTerms] = useState(initial?.payment_terms || '');
  const [notes, setNotes] = useState(initial?.notes || '');
  const [terms, setTerms] = useState(initial?.terms || '');

  const [fieldErrors, setFieldErrors] = useState({});
  const [submittingMode, setSubmittingMode] = useState(null);
  const [showPreview, setShowPreview] = useState(false);

  // ── load business defaults + clients ──
  useEffect(() => {
    if (authLoading || !token) return;
    (async () => {
      try {
        const [b, c, ps, pr] = await Promise.all([
          businessApi.get(token),
          clientApi.list(token, { limit: 100 }),
          paymentSettingsApi.get(token),
          productApi.list(token, { activeOnly: 'true', limit: 200 }),
        ]);
        setBusiness(b.data);
        setClients(c.data.clients || []);
        setPaySettings(ps.data);
        setProducts(Array.isArray(pr.data) ? pr.data : (pr.data?.products || []));
        if (mode === 'create') {
          if (!currency || currency === 'USD') setCurrency(b.data.default_currency || 'USD');
          if (!paymentMethod && ps.data?.default_method) {
            setPaymentMethod(ps.data.default_method);
          }
          if (!issueDate) setIssueDate(new Date().toISOString().slice(0, 10));
          if (b.data?.default_tax_type && b.data.default_tax_type !== 'NONE') {
            setTaxType(b.data.default_tax_type);
            if (b.data.default_tax_rate) setTaxRate(String(b.data.default_tax_rate));
          }
          if (!paymentTerms && b.data?.default_payment_terms) setPaymentTerms(b.data.default_payment_terms);
          if (!notes && b.data?.default_notes) setNotes(b.data.default_notes);
          if (!terms && b.data?.default_terms) setTerms(b.data.default_terms);
          setReady(true);
        }
      } catch (err) {
        if (err.status === 401) router.replace('/login');
        setReady(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, token]);

  const enabledMethods = useMemo(() => {
    const s = paySettings;
    if (!s) return [];
    const list = [];
    if (s.cash_enabled) list.push({ value: 'CASH', label: 'Cash' });
    if (s.bank_enabled) list.push({ value: 'BANK_TRANSFER', label: 'Bank Transfer' });
    if (s.upi_enabled) list.push({ value: 'UPI', label: 'UPI (with QR)' });
    if ((s.stripe_enabled && s.stripe_connection_status === 'CONNECTED') || s.default_method === 'ONLINE') {
      list.push({
        value: 'ONLINE',
        label:
          s.stripe_connection_status === 'CONNECTED'
            ? 'Stripe'
            : 'Stripe — Connect in Settings',
      });
    }
    if (s.paypal_enabled) list.push({ value: 'PAYPAL', label: 'PayPal' });
    if (s.wise_enabled) list.push({ value: 'WISE', label: 'Wise' });
    if (s.razorpay_enabled) list.push({ value: 'RAZORPAY', label: 'Razorpay' });
    if (s.cheque_enabled) list.push({ value: 'CHEQUE', label: 'Cheque' });
    if (s.custom_link_enabled) {
      list.push({ value: 'PAYMENT_LINK', label: s.custom_link_label || 'Custom Payment Link' });
    }
    return list;
  }, [paySettings]);

  function selectClient(id) {
    setClientId(id);
    if (!id) return;
    const c = clients.find((x) => x.id === id);
    if (c) {
      setClientName(c.client_name || '');
      setClientCompany(c.company_name || '');
      setClientEmail(c.email || '');
      setClientPhone(c.phone || '');
      setBillingAddress(c.billing_address || '');
      setShippingAddress(c.shipping_address || '');
      setFieldErrors((prev) => ({ ...prev, clientName: undefined }));
    }
  }

  const updateItem = useCallback((i, field, value) => {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, [field]: value } : it)));
    setFieldErrors((prev) => {
      if (!prev[`item-${i}`]) return prev;
      const next = { ...prev };
      delete next[`item-${i}`];
      return next;
    });
  }, []);

  const duplicateItem = useCallback((i) => {
    setItems((prev) => {
      const next = [...prev];
      next.splice(i + 1, 0, { ...prev[i] });
      return next;
    });
  }, []);

  const moveItem = useCallback((i, delta) => {
    setItems((prev) => {
      const target = i + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(i, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }, []);

  function addFromCatalog(productId) {
    if (!productId) return;
    const p = products.find((x) => x.id === productId);
    if (!p) return;

    setItems((prev) => {
      const next = [
        ...prev,
        {
          description: p.description?.trim() || p.name,
          quantity: '1',
          unit: p.unit || '',
          unitPrice: p.unit_price != null ? (p.unit_price / 100).toString() : '',
        },
      ];
      const first = prev[0];
      const firstIsBlank = prev.length === 1 && !first.description && !first.unitPrice;
      return firstIsBlank ? next.slice(1) : next;
    });

    if (Number(p.tax_rate) > 0 && !taxRate) {
      setTaxRate(String(p.tax_rate));
      if (taxType === 'NONE') setTaxType('CUSTOM');
    }
  }

  function addItem() {
    setItems((prev) => [...prev, blankItem()]);
  }

  const removeItem = useCallback((i) => {
    setItems((prev) => (prev.length === 1 ? prev : prev.filter((_, idx) => idx !== i)));
  }, []);

  const isProduct = type === 'PRODUCT';
  const totals = useMemo(() => {
    const itemsCents = items.map((it) => ({
      quantity: it.quantity,
      unitPriceCents: toMinorUnits(it.unitPrice),
    }));
    return computeTotals({
      items: itemsCents,
      discountType,
      discountValue: discountType === 'FIXED' ? toMinorUnits(discountValue) : Number(discountValue || 0),
      taxType,
      taxRate: Number(taxRate || 0),
      shippingAmount: isProduct ? toMinorUnits(shipping) : 0,
      handlingAmount: isProduct ? toMinorUnits(handling) : 0,
    });
  }, [items, discountType, discountValue, taxType, taxRate, shipping, handling, isProduct]);

  const previewData = useMemo(() => ({
    business,
    meta: {
      invoiceNumber,
      type,
      status: initial?.status || 'DRAFT',
      issueDate,
      dueDate,
      paymentMethod,
      paymentTerms,
    },
    client: {
      name: clientName,
      company: clientCompany,
      email: clientEmail,
      phone: clientPhone,
      billingAddress,
      shippingAddress,
    },
    items: items.map((it) => {
      const qty = parseInt(it.quantity, 10) || 0;
      const unitPriceCents = toMinorUnits(it.unitPrice);
      return {
        description: it.description,
        quantity: it.quantity || '0',
        unit: it.unit,
        unitPriceCents,
        lineTotalCents: qty * unitPriceCents,
      };
    }),
    totals: {
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      taxAmount: totals.taxAmount,
      shipping: isProduct ? toMinorUnits(shipping) : 0,
      handling: isProduct ? toMinorUnits(handling) : 0,
      total: totals.total,
    },
    currency,
    taxType,
    taxRate,
    notes,
    terms,
    paymentDetails: !paySettings
      ? null
      : paymentMethod === 'BANK_TRANSFER'
      ? {
          bank_name: paySettings.bank_name,
          account_holder_name: paySettings.account_holder_name,
          account_number: paySettings.account_number,
          ifsc_swift_code: paySettings.ifsc_swift_code,
          branch_name: paySettings.branch_name,
          account_type: paySettings.account_type,
        }
      : paymentMethod === 'UPI'
      ? { upi_id: paySettings.upi_id, upi_merchant_name: paySettings.upi_merchant_name }
      : paymentMethod === 'PAYPAL'
      ? { paypal_email: paySettings.paypal_email, paypal_link: paySettings.paypal_link }
      : paymentMethod === 'WISE'
      ? {
          wise_account_holder: paySettings.wise_account_holder,
          wise_email: paySettings.wise_email,
          wise_iban: paySettings.wise_iban,
          wise_routing: paySettings.wise_routing,
        }
      : paymentMethod === 'RAZORPAY'
      ? { razorpay_payment_link: paySettings.razorpay_payment_link }
      : paymentMethod === 'CHEQUE'
      ? { cheque_payable_to: paySettings.cheque_payable_to }
      : paymentMethod === 'PAYMENT_LINK'
      ? { custom_link_label: paySettings.custom_link_label, custom_link_url: paySettings.custom_link_url }
      : null,
  }), [
    business, invoiceNumber, type, initial, issueDate, dueDate, paymentMethod, paymentTerms,
    clientName, clientCompany, clientEmail, clientPhone, billingAddress, shippingAddress,
    items, totals, shipping, handling, currency, taxType, taxRate, notes, terms, paySettings,
    isProduct,
  ]);

  function validate() {
    const errors = {};
    let firstMessage = null;

    if (!clientName.trim()) {
      errors.clientName = 'Client name is required.';
      firstMessage = firstMessage || errors.clientName;
    }
    if (issueDate && dueDate && new Date(dueDate) < new Date(issueDate)) {
      errors.dueDate = 'Due date cannot be earlier than issue date.';
      firstMessage = firstMessage || errors.dueDate;
    }
    if (items.length === 0) {
      firstMessage = firstMessage || 'Add at least one line item.';
    }
    items.forEach((item, i) => {
      if (!item.description.trim()) {
        errors[`item-${i}`] = 'Description is required.';
        firstMessage = firstMessage || `Item ${i + 1}: description is required.`;
      } else if ((parseInt(item.quantity, 10) || 0) <= 0) {
        errors[`item-${i}`] = 'Quantity must be greater than 0.';
        firstMessage = firstMessage || `Item ${i + 1}: quantity must be greater than 0.`;
      }
    });

    setFieldErrors(errors);
    return firstMessage;
  }

  async function submitInvoice(shouldSend = false) {
    const err = validate();
    if (err) {
      toast.error(err);
      return;
    }

    const payload = {
      type,
      client_id: clientId || undefined,
      invoice_number: invoiceNumber.trim() || undefined,
      client_name: clientName.trim(),
      client_company: clientCompany.trim() || undefined,
      client_email: clientEmail.trim() || undefined,
      client_phone: clientPhone.trim() || undefined,
      client_address: billingAddress.trim() || undefined,
      shipping_address: shippingAddress.trim() || undefined,
      currency,
      discount_type: discountType,
      discount_value:
        discountType === 'FIXED' ? toMinorUnits(discountValue) : Number(discountValue || 0),
      tax_type: taxType,
      tax_rate: Number(taxRate || 0),
      shipping_amount: isProduct ? toMinorUnits(shipping) : 0,
      handling_amount: isProduct ? toMinorUnits(handling) : 0,
      payment_method: paymentMethod || undefined,
      payment_terms: paymentTerms.trim() || undefined,
      notes: notes.trim() || undefined,
      terms: terms.trim() || undefined,
      issue_date: issueDate || undefined,
      due_date: dueDate || undefined,
      items: items.map((it) => ({
        description: it.description.trim(),
        quantity: parseInt(it.quantity, 10),
        unit: it.unit.trim() || undefined,
        unit_price: toMinorUnits(it.unitPrice),
      })),
    };

    setSubmittingMode(shouldSend ? 'send' : 'save');
    try {
      let targetId = invoiceId;
      if (mode === 'edit') {
        await invoiceApi.update(token, invoiceId, payload);
      } else {
        const res = await invoiceApi.create(token, payload);
        targetId = res.data.invoiceId;
      }

      if (shouldSend) {
        const sendRes = await invoiceApi.send(token, targetId);
        if (sendRes?.data?.emailed) {
          toast.success('Invoice saved and emailed to the client.');
        } else {
          toast.success('Invoice marked Sent (email delivery unavailable or no server SMTP).');
        }
      } else {
        toast.success(mode === 'edit' ? 'Invoice updated.' : 'Invoice draft created.');
      }

      router.push(`/invoices/${targetId}`);
    } catch (e2) {
      if (e2.status === 401) router.replace('/login');
      else if (e2.code === 'DUPLICATE_INVOICE_NUMBER') {
        setFieldErrors((p) => ({ ...p, invoiceNumber: 'This invoice number is already in use.' }));
        toast.error('That invoice number is already in use.');
      } else {
        toast.error(e2.message || 'Could not save the invoice.');
      }
    } finally {
      setSubmittingMode(null);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitInvoice(false);
  }

  function preventEnterSubmit(e) {
    if (e.key === 'Enter' && e.target?.tagName === 'INPUT') {
      e.preventDefault();
    }
  }

  if (authLoading || !ready) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size={24} />
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit} onKeyDown={preventEnterSubmit} noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ── Main Editor Column ── */}
        <div className="lg:col-span-2 space-y-5">
          {/* 1. Document Meta + Parties */}
          <Card className="space-y-6">
            <div>
              <h2 className="text-sm font-semibold text-foreground mb-4">Invoice Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Select
                  label="Type"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  options={[
                    { value: 'SERVICE', label: 'Service' },
                    { value: 'PRODUCT', label: 'Product' },
                  ]}
                />
                <Input
                  label="Invoice Number"
                  value={invoiceNumber}
                  error={fieldErrors.invoiceNumber}
                  onChange={(e) => {
                    setInvoiceNumber(e.target.value);
                    setFieldErrors((p) => ({ ...p, invoiceNumber: undefined }));
                  }}
                  placeholder="Auto-generated"
                />
                <Select
                  label="Currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  options={SUPPORTED_CURRENCIES.map((c) => ({ value: c, label: c }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <DatePicker label="Issue Date" value={issueDate} onChange={setIssueDate} />
                <div className="space-y-1.5">
                  <DatePicker
                    label="Due Date"
                    value={dueDate}
                    error={fieldErrors.dueDate}
                    onChange={(val) => {
                      setDueDate(val);
                      setFieldErrors((p) => ({ ...p, dueDate: undefined }));
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    {DUE_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setDueDate(addDaysToIso(issueDate, preset.days));
                          setPaymentTerms(preset.term);
                          setFieldErrors((p) => ({ ...p, dueDate: undefined }));
                        }}
                        className="px-2 py-0.5 rounded border border-border bg-muted/40 hover:bg-accent text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-border pt-5 grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* From summary */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">From</span>
                  <Link href="/settings?tab=business" className="text-xs text-primary hover:underline">
                    Edit
                  </Link>
                </div>
                {business?.business_name ? (
                  <div className="rounded-md bg-muted/40 border border-border/70 p-3 text-xs text-muted-foreground space-y-0.5">
                    <p className="font-medium text-foreground text-sm">{business.business_name}</p>
                    {business.business_email && <p className="truncate">{business.business_email}</p>}
                    {business.business_phone && <p>{business.business_phone}</p>}
                    {business.business_address && (
                      <p className="whitespace-pre-line line-clamp-3">{business.business_address}</p>
                    )}
                  </div>
                ) : (
                  <p className="rounded-md bg-muted/40 border border-dashed border-border p-3 text-xs text-muted-foreground">
                    No business profile yet.{' '}
                    <Link href="/settings?tab=business" className="text-primary hover:underline">
                      Configure in Settings
                    </Link>
                  </p>
                )}
              </div>

              {/* Bill To */}
              <div className="md:col-span-2 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Bill To</span>
                  {clients.length > 0 && (
                    <Select
                      aria-label="Select a saved client"
                      value={clientId}
                      onChange={(e) => selectClient(e.target.value)}
                      className="h-8 text-xs w-52"
                      options={[
                        { value: '', label: 'Fill from saved clients…' },
                        ...clients.map((c) => ({
                          value: c.id,
                          label: c.company_name ? `${c.client_name} — ${c.company_name}` : c.client_name,
                        })),
                      ]}
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Input
                    label="Client Name"
                    value={clientName}
                    error={fieldErrors.clientName}
                    onChange={(e) => {
                      setClientName(e.target.value);
                      setClientId('');
                      setFieldErrors((p) => ({ ...p, clientName: undefined }));
                    }}
                    placeholder="Acme Corp"
                    required
                  />
                  <Input
                    label="Company"
                    value={clientCompany}
                    onChange={(e) => setClientCompany(e.target.value)}
                    placeholder="Optional"
                  />
                  <Input
                    label="Email"
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="billing@acme.com"
                  />
                  <Input
                    label="Phone"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="+1 555 0100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Textarea
                    label="Billing Address"
                    value={billingAddress}
                    onChange={(e) => setBillingAddress(e.target.value)}
                    rows={2}
                  />
                  {type === 'PRODUCT' && (
                    <Textarea
                      label="Shipping Address"
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      rows={2}
                    />
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* 2. Line Items */}
          <LineItemsSection
            items={items}
            products={products}
            currency={currency}
            fieldErrors={fieldErrors}
            onAddFromCatalog={addFromCatalog}
            onAddItem={addItem}
            onUpdateItem={updateItem}
            onMoveItem={moveItem}
            onDuplicateItem={duplicateItem}
            onRemoveItem={removeItem}
          />

          {/* 3. Adjustments, Payment & Notes */}
          <Card className="space-y-6">
            <div>
              <h2 className="text-sm font-semibold text-foreground mb-4">Discounts, Taxes &amp; Shipping</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Discount Type"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value)}
                  options={[
                    { value: 'NONE', label: 'No discount' },
                    { value: 'PERCENTAGE', label: 'Percentage (%)' },
                    { value: 'FIXED', label: `Fixed (${currency})` },
                  ]}
                />
                <Input
                  label={discountType === 'PERCENTAGE' ? 'Discount %' : `Discount (${currency})`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  disabled={discountType === 'NONE'}
                />
                <Select
                  label="Tax Type"
                  value={taxType}
                  onChange={(e) => setTaxType(e.target.value)}
                  options={[
                    { value: 'NONE', label: 'No tax' },
                    { value: 'GST', label: 'GST' },
                    { value: 'VAT', label: 'VAT' },
                    { value: 'SALES', label: 'Sales Tax' },
                    { value: 'CUSTOM', label: 'Custom' },
                  ]}
                />
                <Input
                  label="Tax Rate %"
                  type="number"
                  min="0"
                  step="0.01"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  disabled={taxType === 'NONE'}
                />
                {isProduct && (
                  <>
                    <Input
                      label={`Shipping (${currency})`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={shipping}
                      onChange={(e) => setShipping(e.target.value)}
                    />
                    <Input
                      label={`Handling (${currency})`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={handling}
                      onChange={(e) => setHandling(e.target.value)}
                    />
                  </>
                )}
              </div>
            </div>

            <div className="border-t border-border pt-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Payment &amp; Terms</h2>
                <Link href="/settings?tab=payments" className="text-xs text-primary hover:underline">
                  Configure methods
                </Link>
              </div>

              {enabledMethods.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No payment methods enabled.{' '}
                  <Link href="/settings?tab=payments" className="text-primary hover:underline">
                    Enable methods in Payment Settings
                  </Link>
                  .
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Payment Method"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    options={[{ value: '', label: 'Not specified' }, ...enabledMethods]}
                  />
                  <Input
                    label="Payment Terms"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    placeholder="e.g. Net 15"
                  />
                </div>
              )}

              {paymentMethod === 'BANK_TRANSFER' && paySettings && (
                <div className="rounded-md bg-muted/40 border border-border p-3 text-xs text-muted-foreground space-y-0.5">
                  <p className="font-medium text-foreground">Saved bank details (attached automatically):</p>
                  <p>{paySettings.bank_name || '—'} · {paySettings.account_holder_name || '—'}</p>
                  <p>A/C: {paySettings.account_number || '—'} · {paySettings.ifsc_swift_code || '—'}</p>
                </div>
              )}
              {paymentMethod === 'UPI' && paySettings && (
                <div className="rounded-md bg-muted/40 border border-border p-3 text-xs text-muted-foreground space-y-0.5">
                  <p className="font-medium text-foreground">Saved UPI details (QR embedded automatically):</p>
                  <p>{paySettings.upi_id || '—'}{paySettings.upi_merchant_name ? ` · ${paySettings.upi_merchant_name}` : ''}</p>
                </div>
              )}
              {paymentMethod === 'ONLINE' && (
                <p className="text-xs text-muted-foreground">
                  {paySettings?.stripe_connection_status === 'CONNECTED'
                    ? 'Stripe is selected for this invoice. Once sent, you can initiate or verify checkout from the authenticated invoice view.'
                    : 'Stripe is set as your default mode, but your Stripe account is not connected yet. Connect it in Settings → Payment Methods.'}
                </p>
              )}
              {paymentMethod === 'PAYPAL' && paySettings && (
                <div className="rounded-md bg-muted/40 border border-border p-3 text-xs text-muted-foreground space-y-0.5">
                  <p className="font-medium text-foreground">Saved PayPal details:</p>
                  <p>{paySettings.paypal_email || paySettings.paypal_link || 'Connected PayPal account'}</p>
                </div>
              )}
              {paymentMethod === 'WISE' && paySettings && (
                <div className="rounded-md bg-muted/40 border border-border p-3 text-xs text-muted-foreground space-y-0.5">
                  <p className="font-medium text-foreground">Saved Wise details:</p>
                  <p>{paySettings.wise_account_holder || '—'} · {paySettings.wise_iban || paySettings.wise_email || '—'}</p>
                </div>
              )}
              {paymentMethod === 'RAZORPAY' && paySettings && (
                <div className="rounded-md bg-muted/40 border border-border p-3 text-xs text-muted-foreground space-y-0.5">
                  <p className="font-medium text-foreground">Razorpay Checkout:</p>
                  <p>{paySettings.razorpay_connection_status === 'CONNECTED' ? 'Connected account (live checkout links)' : (paySettings.razorpay_payment_link || '—')}</p>
                </div>
              )}
              {paymentMethod === 'CHEQUE' && paySettings && (
                <div className="rounded-md bg-muted/40 border border-border p-3 text-xs text-muted-foreground space-y-0.5">
                  <p className="font-medium text-foreground">Cheque payable to:</p>
                  <p>{paySettings.cheque_payable_to || '—'}</p>
                </div>
              )}
              {paymentMethod === 'PAYMENT_LINK' && paySettings && (
                <div className="rounded-md bg-muted/40 border border-border p-3 text-xs text-muted-foreground space-y-0.5">
                  <p className="font-medium text-foreground">{paySettings.custom_link_label || 'Payment Link'}:</p>
                  <p>{paySettings.custom_link_url || '—'}</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <Textarea
                  label="Notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Thank you for your business."
                />
                <Textarea
                  label="Terms & Conditions"
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  rows={2}
                  placeholder="Late payments may incur additional charges."
                />
              </div>
            </div>
          </Card>
        </div>

        {/* ── Sticky Live Summary ── */}
        <PricingSummaryPanel
          mode={mode}
          invoiceId={invoiceId}
          status={initial?.status || 'DRAFT'}
          totals={totals}
          currency={currency}
          taxType={taxType}
          taxRate={taxRate}
          shipping={shipping}
          handling={handling}
          dueDate={dueDate}
          paymentMethod={paymentMethod}
          canSaveAndSend={Boolean(clientEmail.trim())}
          submittingMode={submittingMode}
          onPreview={() => setShowPreview(true)}
          onSaveAndSend={() => submitInvoice(true)}
        />
      </div>

      {/* Sticky mobile action bar */}
      <div className="lg:hidden sticky bottom-0 z-20 -mx-4 sm:-mx-6 mt-4 px-4 sm:px-6 py-3 bg-background/95 backdrop-blur border-t border-border flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground">Total</p>
          <p className="text-sm font-semibold text-foreground tabular-nums">
            {formatMoney(totals.total, currency)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setShowPreview(true)} disabled={Boolean(submittingMode)}>
            <Eye className="h-3.5 w-3.5" /> Preview
          </Button>
          <Button type="submit" size="sm" disabled={Boolean(submittingMode)}>
            {submittingMode === 'save' ? <Spinner size={14} /> : <Save className="h-3.5 w-3.5" />}
            {mode === 'edit' ? 'Save' : 'Save Draft'}
          </Button>
        </div>
      </div>
      </form>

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
    </>
  );
}
