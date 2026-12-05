'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Play, Pause, Trash2, Edit3, Repeat, Mail } from 'lucide-react';

import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { recurringApi, clientApi, businessApi, paymentSettingsApi } from '@/lib/api';
import { formatMoney, formatDate } from '@/lib/format';
import { SUPPORTED_CURRENCIES, CURRENCY_LABELS, PAYMENT_METHOD_CATALOG } from '@/lib/regions';

import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Label from '@/components/ui/Label';
import Select from '@/components/ui/Select';
import Modal from '@/components/ui/Modal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import EmptyState from '@/components/ui/EmptyState';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';
import Skeleton from '@/components/ui/Skeleton';

const FREQUENCIES = [
  { value: 'WEEKLY', label: 'Weekly (every 7 days)' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly (every 3 months)' },
];

const FREQUENCY_LABELS = {
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  QUARTERLY: 'Quarterly',
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function emptyItem() {
  return { description: '', quantity: 1, unit: 'svc', unit_price_major: '' };
}

function emptyForm(defaultCurrency = 'USD', defaultMethod = 'BANK_TRANSFER') {
  return {
    title: '',
    client_id: '',
    frequency: 'MONTHLY',
    next_run_at: todayIso(),
    auto_send: false,
    type: 'SERVICE',
    currency: defaultCurrency,
    payment_method: defaultMethod,
    due_days: 14,
    notes: '',
    terms: '',
    items: [emptyItem()],
  };
}

function templateTotalCents(template) {
  const items = Array.isArray(template?.items) ? template.items : [];
  return items.reduce((sum, it) => {
    const qty = Number(it.quantity) || 0;
    const price = Number(it.unit_price) || 0;
    return sum + Math.round(qty * price);
  }, 0);
}

export default function RecurringPage() {
  const { token, loading: authLoading } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [schedules, setSchedules] = useState([]);
  const [clients, setClients] = useState([]);
  const [defaults, setDefaults] = useState({ currency: 'USD', method: 'BANK_TRANSFER' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [acting, setActing] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => emptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadAll = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const [recRes, cliRes, bizRes, payRes] = await Promise.all([
        recurringApi.list(token),
        clientApi.list(token, { limit: 200 }),
        businessApi.get(token).catch(() => null),
        paymentSettingsApi.get(token).catch(() => null),
      ]);
      setSchedules(Array.isArray(recRes.data) ? recRes.data : []);
      setClients(cliRes.data?.clients || []);
      const curr = bizRes?.data?.default_currency || 'USD';
      const method = payRes?.data?.default_method || 'BANK_TRANSFER';
      setDefaults({ currency: curr, method });
    } catch (err) {
      if (err.status === 401) {
        router.replace('/login');
        return;
      }
      setError(err.message || 'Could not load recurring schedules.');
    } finally {
      setLoading(false);
    }
  }, [token, router]);

  useEffect(() => {
    if (authLoading) return;
    if (!token) {
      router.replace('/login');
      return;
    }
    loadAll();
  }, [authLoading, token, loadAll, router]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm(defaults.currency, defaults.method));
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(row) {
    const t = row.template_data || {};
    setEditingId(row.id);
    setForm({
      title: row.title || '',
      client_id: row.client_id || '',
      frequency: row.frequency || 'MONTHLY',
      next_run_at: String(row.next_run_at || todayIso()).slice(0, 10),
      auto_send: Boolean(row.auto_send),
      type: t.type || 'SERVICE',
      currency: t.currency || defaults.currency,
      payment_method: t.payment_method || defaults.method,
      due_days: t.due_days ?? 14,
      notes: t.notes || '',
      terms: t.terms || '',
      items:
        Array.isArray(t.items) && t.items.length > 0
          ? t.items.map((it) => ({
              description: it.description || '',
              quantity: it.quantity ?? 1,
              unit: it.unit || '',
              unit_price_major: ((Number(it.unit_price) || 0) / 100).toFixed(2),
            }))
          : [emptyItem()],
    });
    setFormError('');
    setModalOpen(true);
  }

  function updateItem(idx, patch) {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    }));
  }

  function addItemRow() {
    setForm((prev) => ({ ...prev, items: [...prev.items, emptyItem()] }));
  }

  function removeItemRow(idx) {
    setForm((prev) => ({
      ...prev,
      items: prev.items.length > 1 ? prev.items.filter((_, i) => i !== idx) : prev.items,
    }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');

    if (!form.title.trim()) {
      setFormError('Schedule title is required.');
      return;
    }
    if (!form.client_id) {
      setFormError('Please select a client.');
      return;
    }

    const parsedItems = form.items
      .filter((it) => it.description.trim())
      .map((it) => ({
        description: it.description.trim(),
        quantity: Number(it.quantity) || 1,
        unit: it.unit?.trim() || null,
        unit_price: Math.round((parseFloat(it.unit_price_major) || 0) * 100),
      }));

    if (parsedItems.length === 0) {
      setFormError('Add at least one line item with a description.');
      return;
    }

    const selectedClient = clients.find((c) => c.id === form.client_id);
    const payload = {
      title: form.title.trim(),
      client_id: form.client_id,
      frequency: form.frequency,
      next_run_at: form.next_run_at,
      auto_send: form.auto_send,
      template_data: {
        type: form.type,
        client_name: selectedClient?.client_name || null,
        client_email: selectedClient?.email || null,
        currency: form.currency,
        payment_method: form.payment_method,
        due_days: parseInt(form.due_days, 10) || 14,
        notes: form.notes.trim() || null,
        terms: form.terms.trim() || null,
        items: parsedItems,
      },
    };

    setSaving(true);
    try {
      if (editingId) {
        await recurringApi.update(token, editingId, payload);
        toast.success('Recurring schedule updated.');
      } else {
        await recurringApi.create(token, payload);
        toast.success('Recurring schedule created.');
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err.message || 'Could not save recurring schedule.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(row) {
    setActing(row.id);
    try {
      await recurringApi.update(token, row.id, { is_active: !row.is_active });
      toast.success(row.is_active ? 'Schedule paused.' : 'Schedule resumed.');
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Could not update schedule.');
    } finally {
      setActing(null);
    }
  }

  async function handleRunDue() {
    setActing('run-due');
    try {
      const res = await recurringApi.runDue(token);
      const gen = res.data?.generated || 0;
      if (gen === 0) {
        toast.info('No active schedules are due today.');
      } else {
        toast.success(`Generated ${gen} invoice${gen === 1 ? '' : 's'} from due schedules.`);
      }
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Could not process due schedules.');
    } finally {
      setActing(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setActing(deleteTarget.id);
    try {
      await recurringApi.remove(token, deleteTarget.id);
      toast.success('Recurring schedule deleted.');
      setDeleteTarget(null);
      await loadAll();
    } catch (err) {
      toast.error(err.message || 'Could not delete recurring schedule.');
    } finally {
      setActing(null);
    }
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <PageHeader
        title="Recurring Invoices"
        description="Automate retainers and repeat billing schedules for your clients."
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRunDue}
              disabled={acting !== null || loading}
            >
              {acting === 'run-due' ? <Spinner size={14} /> : <Play className="h-3.5 w-3.5" />}
              Run Due Now
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" /> New Schedule
            </Button>
          </div>
        }
      />

      {error && <Alert variant="error">{error}</Alert>}

      {loading ? (
        <Card className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : schedules.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Repeat className="h-5 w-5" />}
            title="No recurring schedules yet"
            description="Set up weekly, monthly, or quarterly retainers so InvoiceForge generates draft or emailed invoices automatically."
            action={
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" /> Create Recurring Schedule
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {schedules.map((row) => {
            const template = row.template_data || {};
            const totalCents = templateTotalCents(template);
            const clientLabel = row.linked_client_name || template.client_name || 'Client';
            return (
              <Card key={row.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-foreground truncate">{row.title}</h2>
                    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-secondary text-secondary-foreground">
                      {FREQUENCY_LABELS[row.frequency] || row.frequency}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        row.is_active
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {row.is_active ? 'Active' : 'Paused'}
                    </span>
                    {row.auto_send && (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium bg-primary/10 text-primary">
                        <Mail className="h-3 w-3" /> Auto-email
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {clientLabel} · Next run: <span className="text-foreground font-medium">{formatDate(row.next_run_at)}</span>
                    {row.last_run_at && ` · Last run: ${formatDate(row.last_run_at)}`}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span className="text-sm font-semibold text-foreground tabular-nums">
                    {formatMoney(totalCents, template.currency || 'USD')}
                  </span>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleToggleActive(row)}
                      disabled={acting !== null}
                      title={row.is_active ? 'Pause schedule' : 'Resume schedule'}
                    >
                      {row.is_active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(row)}
                      disabled={acting !== null}
                      title="Edit schedule"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(row)}
                      disabled={acting !== null}
                      title="Delete schedule"
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Recurring Schedule' : 'New Recurring Schedule'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="rec-title" required>Schedule Title</Label>
              <Input
                id="rec-title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Monthly Design Retainer"
                required
              />
            </div>

            <div>
              <Label required>Client</Label>
              <Select
                value={form.client_id}
                onValueChange={(v) => setForm({ ...form, client_id: v })}
                placeholder="Select client…"
                options={clients.map((c) => ({
                  value: c.id,
                  label: c.company_name ? `${c.client_name} (${c.company_name})` : c.client_name,
                }))}
              />
            </div>

            <div>
              <Label>Frequency</Label>
              <Select
                value={form.frequency}
                onValueChange={(v) => setForm({ ...form, frequency: v })}
                options={FREQUENCIES}
              />
            </div>

            <div>
              <Label htmlFor="rec-next-run" required>Next Run Date</Label>
              <Input
                id="rec-next-run"
                type="date"
                value={form.next_run_at}
                onChange={(e) => setForm({ ...form, next_run_at: e.target.value })}
                required
              />
            </div>

            <div>
              <Label>Currency</Label>
              <Select
                value={form.currency}
                onValueChange={(v) => setForm({ ...form, currency: v })}
                options={SUPPORTED_CURRENCIES.map((code) => ({
                  value: code,
                  label: CURRENCY_LABELS[code] || code,
                }))}
              />
            </div>

            <div>
              <Label>Payment Method</Label>
              <Select
                value={form.payment_method}
                onValueChange={(v) => setForm({ ...form, payment_method: v })}
                options={PAYMENT_METHOD_CATALOG.map((m) => ({
                  value: m.id,
                  label: m.label,
                }))}
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <Label className="mb-0">Line Items</Label>
              <Button type="button" variant="ghost" size="sm" onClick={addItemRow}>
                <Plus className="h-3.5 w-3.5" /> Add item
              </Button>
            </div>
            <div className="space-y-2">
              {form.items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-6">
                    <Input
                      placeholder="Description"
                      value={item.description}
                      onChange={(e) => updateItem(idx, { description: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => updateItem(idx, { quantity: e.target.value })}
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Rate"
                      value={item.unit_price_major}
                      onChange={(e) => updateItem(idx, { unit_price_major: e.target.value })}
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeItemRow(idx)}
                      disabled={form.items.length === 1}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={form.auto_send}
              onChange={(e) => setForm({ ...form, auto_send: e.target.checked })}
              className="h-4 w-4 rounded border-input accent-primary"
            />
            Automatically email the PDF invoice to the client when generated
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Schedule'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete recurring schedule?"
        description={`This stops future automatic invoices for "${deleteTarget?.title || ''}". Already generated invoices are kept.`}
        confirmLabel="Delete Schedule"
        danger
        loading={Boolean(deleteTarget && acting === deleteTarget.id)}
      />
    </div>
  );
}
