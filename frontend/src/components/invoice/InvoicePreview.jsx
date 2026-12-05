'use client';

import { formatMoney, formatDate } from '@/lib/format';

// Printable-style invoice document. Always renders on a white "paper" surface
// so it mirrors the exported PDF in both light and dark modes.
export default function InvoicePreview({
  business,
  meta = {},
  client = {},
  items = [],
  totals = {},
  currency = 'USD',
  taxType = 'NONE',
  taxRate = 0,
  notes,
  terms,
  paymentDetails = null,
}) {
  const accent = /^#[0-9a-fA-F]{6}$/.test(business?.brand_color || '')
    ? business.brand_color
    : '#0f172a';
  const rawTemplate = String(meta.template || business?.invoice_template || 'CLASSIC').toUpperCase();
  const template = ['CLASSIC', 'MODERN', 'MINIMAL'].includes(rawTemplate) ? rawTemplate : 'CLASSIC';

  return (
    <div className="bg-white text-slate-800 rounded-lg border border-slate-200 shadow-sm overflow-hidden text-sm leading-relaxed">
      {template === 'CLASSIC' && <div className="h-1 w-full" style={{ backgroundColor: accent }} />}

      {template === 'MODERN' && (
        <div
          className="px-6 sm:px-10 py-6 text-white flex flex-col sm:flex-row sm:items-start justify-between gap-4"
          style={{ backgroundColor: accent }}
        >
          <div className="min-w-0">
            {business && business.logo_data && (
              // eslint-disable-next-line @next/next/no-img-element -- base64 data URL from our own API
              <img
                src={`data:${business.logo_mime || 'image/png'};base64,${business.logo_data}`}
                alt={business.business_name ? `${business.business_name} logo` : 'Business logo'}
                className="max-h-12 max-w-[160px] object-contain mb-2 bg-white/95 rounded p-1"
              />
            )}
            <p className="text-base font-bold text-white">
              {business?.business_name || 'Your business details'}
            </p>
            {business && (
              <div className="text-xs text-white/80 mt-1 space-y-0.5">
                {business.business_address && <p className="whitespace-pre-line">{business.business_address}</p>}
                {[business.business_email, business.business_phone, business.website]
                  .filter(Boolean)
                  .join(' · ') && (
                  <p>{[business.business_email, business.business_phone, business.website].filter(Boolean).join(' · ')}</p>
                )}
                {business.gst_number && <p>GST/VAT: {business.gst_number}</p>}
              </div>
            )}
          </div>
          <div className="sm:text-right shrink-0">
            <h1 className="text-2xl font-bold tracking-tight text-white">INVOICE</h1>
            <p className="font-mono text-xs text-white/85 mt-1">
              {meta.invoiceNumber || 'Auto-generated'}
            </p>
            <span className="inline-block mt-2 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-white/15 text-white border border-white/25">
              {meta.status || 'DRAFT'}
            </span>
          </div>
        </div>
      )}

      <div className="p-6 sm:p-10">
      {/* Header (Classic & Minimal) */}
      {template !== 'MODERN' && (
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
          <div className="min-w-0">
            {business && business.logo_data && (
              // eslint-disable-next-line @next/next/no-img-element -- base64 data URL from our own API
              <img
                src={`data:${business.logo_mime || 'image/png'};base64,${business.logo_data}`}
                alt={business.business_name ? `${business.business_name} logo` : 'Business logo'}
                className="max-h-14 max-w-[180px] object-contain mb-2.5"
              />
            )}
            {business && business.business_name ? (
              <>
                <p className="text-base font-bold text-slate-900">{business.business_name}</p>
                <div className="text-xs text-slate-500 mt-1 space-y-0.5">
                  {business.business_address && <p className="whitespace-pre-line">{business.business_address}</p>}
                  {business.business_email && <p>{business.business_email}</p>}
                  {business.business_phone && <p>{business.business_phone}</p>}
                  {business.website && <p>{business.website}</p>}
                  {business.gst_number && <p>GST/VAT: {business.gst_number}</p>}
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-400">Your business details</p>
            )}
          </div>

          <div className="sm:text-right shrink-0">
            <h1
              className={template === 'MINIMAL' ? 'text-xl font-semibold tracking-tight text-slate-900' : 'text-2xl font-bold tracking-tight'}
              style={template === 'MINIMAL' ? undefined : { color: accent }}
            >
              {template === 'MINIMAL' ? 'Invoice' : 'INVOICE'}
            </h1>
            <p className="font-mono text-xs text-slate-500 mt-1">
              {meta.invoiceNumber || 'Auto-generated'}
            </p>
            <span className="inline-block mt-2 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              {meta.status || 'DRAFT'}
            </span>
          </div>
        </div>
      )}

      <div className="border-t border-slate-200/80 my-6" />

      {/* Bill to + meta */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">Bill To</p>
          <p className="font-semibold text-slate-900">{client.name || 'Client name'}</p>
          <div className="text-xs text-slate-500 space-y-0.5 mt-0.5">
            {client.company && <p>{client.company}</p>}
            {client.email && <p>{client.email}</p>}
            {client.phone && <p>{client.phone}</p>}
            {client.billingAddress && <p className="whitespace-pre-line">{client.billingAddress}</p>}
          </div>
          {meta.type === 'PRODUCT' && client.shippingAddress && (
            <div className="mt-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">Ship To</p>
              <p className="text-xs text-slate-500 whitespace-pre-line">{client.shippingAddress}</p>
            </div>
          )}
        </div>

        <div className="sm:text-right text-xs text-slate-600 space-y-1 shrink-0 tabular-nums">
          <div className="flex sm:justify-end gap-3">
            <span className="text-slate-400">Issued</span>
            <span className="font-medium text-slate-800">{formatDate(meta.issueDate)}</span>
          </div>
          <div className="flex sm:justify-end gap-3">
            <span className="text-slate-400">Due</span>
            <span className="font-medium text-slate-800">{formatDate(meta.dueDate)}</span>
          </div>
          {meta.paymentMethod && (
            <div className="flex sm:justify-end gap-3">
              <span className="text-slate-400">Method</span>
              <span className="font-medium text-slate-800">{meta.paymentMethod.replace('_', ' ')}</span>
            </div>
          )}
          {meta.paymentTerms && (
            <div className="flex sm:justify-end gap-3">
              <span className="text-slate-400">Terms</span>
              <span className="font-medium text-slate-800">{meta.paymentTerms}</span>
            </div>
          )}
        </div>
      </div>

      {/* Items */}
      <div className="mt-7 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-200">
              <th className="text-left py-2.5 font-semibold">Description</th>
              <th className="text-right py-2.5 font-semibold w-12">Qty</th>
              <th className="text-left py-2.5 font-semibold w-16 pl-3">Unit</th>
              <th className="text-right py-2.5 font-semibold w-24">Price</th>
              <th className="text-right py-2.5 font-semibold w-24">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400">
                  No items yet
                </td>
              </tr>
            ) : (
              items.map((it, i) => (
                <tr key={i}>
                  <td className="py-2.5 text-slate-800 font-medium">
                    {it.description || <span className="text-slate-300 font-normal">Item description</span>}
                  </td>
                  <td className="py-2.5 text-right text-slate-600 tabular-nums">{it.quantity}</td>
                  <td className="py-2.5 text-slate-500 pl-3">{it.unit || '—'}</td>
                  <td className="py-2.5 text-right text-slate-600 tabular-nums">
                    {formatMoney(it.unitPriceCents, currency)}
                  </td>
                  <td className="py-2.5 text-right text-slate-900 font-semibold tabular-nums">
                    {formatMoney(it.lineTotalCents, currency)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="flex justify-end mt-5">
        <div className="w-full sm:w-64 space-y-1.5 text-xs">
          <Row label="Subtotal" value={formatMoney(totals.subtotal, currency)} />
          {totals.discountAmount > 0 && (
            <Row label="Discount" value={`-${formatMoney(totals.discountAmount, currency)}`} />
          )}
          {totals.taxAmount > 0 && (
            <Row
              label={taxType && taxType !== 'NONE' ? `${taxType} (${taxRate || 0}%)` : 'Tax'}
              value={formatMoney(totals.taxAmount, currency)}
            />
          )}
          {totals.shipping > 0 && <Row label="Shipping" value={formatMoney(totals.shipping, currency)} />}
          {totals.handling > 0 && <Row label="Handling" value={formatMoney(totals.handling, currency)} />}
          <div className="flex justify-between border-t border-slate-200 pt-2.5 mt-2 text-sm font-bold text-slate-900">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(totals.total, currency)}</span>
          </div>
        </div>
      </div>

      {/* Payment details snapshot */}
      {paymentDetails && Object.values(paymentDetails).some(Boolean) && (
        <div className="border-t border-slate-100 mt-6 pt-4 text-xs text-slate-600">
          <p className="font-semibold text-slate-800 mb-1">Payment Details</p>
          <div className="space-y-0.5">
            {paymentDetails.upi_id && <p>UPI ID: {paymentDetails.upi_id}</p>}
            {paymentDetails.upi_merchant_name && <p>Merchant: {paymentDetails.upi_merchant_name}</p>}
            {paymentDetails.upi_id && (
              <p className="text-[11px] text-blue-600">UPI QR code is embedded on the exported PDF.</p>
            )}
            {paymentDetails.bank_name && <p>Bank: {paymentDetails.bank_name}</p>}
            {paymentDetails.account_holder_name && <p>Account Holder: {paymentDetails.account_holder_name}</p>}
            {paymentDetails.account_number && <p>Account Number: {paymentDetails.account_number}</p>}
            {paymentDetails.ifsc_swift_code && <p>IFSC/SWIFT: {paymentDetails.ifsc_swift_code}</p>}
            {paymentDetails.branch_name && <p>Branch: {paymentDetails.branch_name}</p>}
            {paymentDetails.account_type && <p>Account Type: {paymentDetails.account_type}</p>}
            {paymentDetails.paypal_email && <p>PayPal Email: {paymentDetails.paypal_email}</p>}
            {paymentDetails.paypal_link && <p>PayPal Link: {paymentDetails.paypal_link}</p>}
            {paymentDetails.wise_account_holder && <p>Wise Account Holder: {paymentDetails.wise_account_holder}</p>}
            {paymentDetails.wise_email && <p>Wise Email: {paymentDetails.wise_email}</p>}
            {paymentDetails.wise_iban && <p>IBAN / Account: {paymentDetails.wise_iban}</p>}
            {paymentDetails.wise_routing && <p>Routing / BIC: {paymentDetails.wise_routing}</p>}
            {paymentDetails.razorpay_payment_link && <p>Razorpay Link: {paymentDetails.razorpay_payment_link}</p>}
            {paymentDetails.cheque_payable_to && <p>Cheque Payable To: {paymentDetails.cheque_payable_to}</p>}
            {paymentDetails.custom_link_url && (
              <p>{paymentDetails.custom_link_label || 'Payment Link'}: {paymentDetails.custom_link_url}</p>
            )}
          </div>
        </div>
      )}

      {/* Notes & terms */}
      {(notes || terms) && (
        <div className="border-t border-slate-100 mt-6 pt-4 space-y-3 text-xs text-slate-600">
          {notes && (
            <div>
              <p className="font-semibold text-slate-800">Notes</p>
              <p className="whitespace-pre-line">{notes}</p>
            </div>
          )}
          {terms && (
            <div>
              <p className="font-semibold text-slate-800">Terms &amp; Conditions</p>
              <p className="whitespace-pre-line">{terms}</p>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between text-slate-500">
      <span>{label}</span>
      <span className="tabular-nums text-slate-800">{value}</span>
    </div>
  );
}
