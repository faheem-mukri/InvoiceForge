'use client';

import Link from 'next/link';
import { Eye, Save, Send } from 'lucide-react';

import { formatMoney } from '@/lib/format';
import { toMinorUnits } from '@/lib/pricing';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';

function SummaryRow({ label, value }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span className="tabular-nums text-foreground">{value}</span>
    </div>
  );
}

export default function PricingSummaryPanel({
  mode,
  invoiceId,
  status,
  totals,
  currency,
  taxType,
  taxRate,
  shipping,
  handling,
  dueDate,
  paymentMethod,
  canSaveAndSend,
  submittingMode,
  onPreview,
  onSaveAndSend,
}) {
  const shippingMinor = toMinorUnits(shipping);
  const handlingMinor = toMinorUnits(handling);
  const busy = Boolean(submittingMode);

  return (
    <div className="lg:col-span-1">
      <div className="lg:sticky lg:top-4 space-y-4">
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Summary</h2>
            <Badge status={status || 'DRAFT'} />
          </div>

          <div className="space-y-2 text-sm border-t border-border pt-3">
            <SummaryRow label="Subtotal" value={formatMoney(totals.subtotal, currency)} />
            {totals.discountAmount > 0 && (
              <SummaryRow label="Discount" value={`-${formatMoney(totals.discountAmount, currency)}`} />
            )}
            {totals.taxAmount > 0 && (
              <SummaryRow
                label={taxType !== 'NONE' ? `${taxType} (${taxRate || 0}%)` : 'Tax'}
                value={formatMoney(totals.taxAmount, currency)}
              />
            )}
            {shippingMinor > 0 && (
              <SummaryRow label="Shipping" value={formatMoney(shippingMinor, currency)} />
            )}
            {handlingMinor > 0 && (
              <SummaryRow label="Handling" value={formatMoney(handlingMinor, currency)} />
            )}
          </div>

          <div className="flex justify-between font-semibold text-foreground text-base border-t border-border pt-3">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(totals.total, currency)}</span>
          </div>

          <div className="text-xs text-muted-foreground space-y-1 border-t border-border pt-3">
            <div className="flex justify-between">
              <span>Due date</span>
              <span className="tabular-nums">{dueDate || '—'}</span>
            </div>
            <div className="flex justify-between">
              <span>Method</span>
              <span>
                {paymentMethod === 'ONLINE'
                  ? 'Stripe'
                  : paymentMethod
                    ? paymentMethod.replace('_', ' ')
                    : '—'}
              </span>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <Button type="submit" className="w-full" disabled={busy}>
              {submittingMode === 'save' ? (
                <span className="flex items-center gap-2 justify-center">
                  <Spinner size={15} /> Saving…
                </span>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  {mode === 'edit' ? 'Save Changes' : 'Save Draft'}
                </>
              )}
            </Button>

            {(!status || status === 'DRAFT') && (
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                disabled={busy || !canSaveAndSend}
                onClick={onSaveAndSend}
                title={!canSaveAndSend ? 'Enter a client email address to send immediately' : undefined}
              >
                {submittingMode === 'send' ? (
                  <span className="flex items-center gap-2 justify-center">
                    <Spinner size={15} /> Saving &amp; Sending…
                  </span>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Save &amp; Email Client
                  </>
                )}
              </Button>
            )}

            <Button type="button" variant="outline" className="w-full" onClick={onPreview} disabled={busy}>
              <Eye className="h-3.5 w-3.5" />
              Preview Invoice
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link href={mode === 'edit' ? `/invoices/${invoiceId}` : '/invoices'}>Cancel</Link>
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
