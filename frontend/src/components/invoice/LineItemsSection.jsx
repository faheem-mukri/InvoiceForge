'use client';

import { memo } from 'react';
import Link from 'next/link';
import { ArrowUp, ArrowDown, Copy, Trash2, Plus } from 'lucide-react';

import { formatMoney } from '@/lib/format';
import { toMinorUnits } from '@/lib/pricing';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Button from '@/components/ui/Button';
import Tooltip from '@/components/ui/Tooltip';

const LineItemRow = memo(function LineItemRow({
  index,
  totalCount,
  item,
  currency,
  error,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}) {
  const qty = parseInt(item.quantity, 10) || 0;
  const lineTotalCents = qty * toMinorUnits(item.unitPrice);

  return (
    <div className="py-3 first:pt-1 last:pb-1 space-y-1.5">
      <div className="grid grid-cols-12 gap-2 items-center">
        <div className="col-span-12 sm:col-span-5">
          <Input
            placeholder="Item or service description"
            value={item.description}
            error={error ? ' ' : undefined}
            className={error ? 'border-destructive focus-visible:ring-destructive' : ''}
            onChange={(e) => onChange(index, 'description', e.target.value)}
          />
        </div>
        <div className="col-span-4 sm:col-span-2">
          <Input
            type="number"
            min="1"
            step="1"
            placeholder="Qty"
            value={item.quantity}
            onChange={(e) => onChange(index, 'quantity', e.target.value)}
          />
        </div>
        <div className="col-span-4 sm:col-span-1">
          <Input
            placeholder="Unit"
            value={item.unit}
            onChange={(e) => onChange(index, 'unit', e.target.value)}
          />
        </div>
        <div className="col-span-4 sm:col-span-2">
          <Input
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={item.unitPrice}
            onChange={(e) => onChange(index, 'unitPrice', e.target.value)}
          />
        </div>
        <div className="col-span-12 sm:col-span-2 flex items-center justify-between sm:justify-end gap-1 text-xs">
          <span className="font-medium text-foreground tabular-nums mr-1">
            {formatMoney(lineTotalCents, currency)}
          </span>
          <Tooltip content="Move up">
            <button
              type="button"
              onClick={() => onMove(index, -1)}
              disabled={index === 0}
              className="p-1 rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"
              aria-label="Move item up"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip content="Move down">
            <button
              type="button"
              onClick={() => onMove(index, 1)}
              disabled={index === totalCount - 1}
              className="p-1 rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"
              aria-label="Move item down"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip content="Duplicate item">
            <button
              type="button"
              onClick={() => onDuplicate(index)}
              className="p-1 rounded text-muted-foreground hover:bg-accent hover:text-primary"
              aria-label="Duplicate item"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          <Tooltip content="Remove item">
            <button
              type="button"
              onClick={() => onRemove(index)}
              disabled={totalCount === 1}
              className="p-1 rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-30 disabled:pointer-events-none"
              aria-label="Remove item"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>
      </div>
      {error && <p className="text-xs text-destructive pl-1">{error}</p>}
    </div>
  );
});

export default function LineItemsSection({
  items,
  products,
  currency,
  fieldErrors,
  onAddFromCatalog,
  onAddItem,
  onUpdateItem,
  onMoveItem,
  onDuplicateItem,
  onRemoveItem,
}) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Line Items</h2>
          {products.length === 0 && (
            <p className="text-xs text-muted-foreground mt-0.5">
              Save reusable items in{' '}
              <Link href="/products" className="text-primary hover:underline">
                Products &amp; Services
              </Link>
              .
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {products.length > 0 && (
            <Select
              aria-label="Add a saved product or service"
              value=""
              onValueChange={(val) => {
                if (val) onAddFromCatalog(val);
              }}
              placeholder="Add from catalog…"
              className="h-8 text-xs w-48"
              options={products.map((p) => ({
                value: p.id,
                label: `${p.name}${p.unit_price != null ? ` — ${formatMoney(p.unit_price, p.currency)}` : ''}`,
              }))}
            />
          )}
          <Button type="button" variant="secondary" size="sm" onClick={onAddItem}>
            <Plus className="h-3.5 w-3.5" />
            Add item
          </Button>
        </div>
      </div>

      <div className="hidden sm:grid grid-cols-12 gap-2 px-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground border-b border-border pb-2">
        <span className="col-span-5">Description</span>
        <span className="col-span-2">Qty</span>
        <span className="col-span-1">Unit</span>
        <span className="col-span-2">Unit Price</span>
        <span className="col-span-2 text-right">Amount &amp; Actions</span>
      </div>

      <div className="divide-y divide-border/70">
        {items.map((item, i) => (
          <LineItemRow
            key={i}
            index={i}
            totalCount={items.length}
            item={item}
            currency={currency}
            error={fieldErrors[`item-${i}`]}
            onChange={onUpdateItem}
            onMove={onMoveItem}
            onDuplicate={onDuplicateItem}
            onRemove={onRemoveItem}
          />
        ))}
      </div>
    </Card>
  );
}
