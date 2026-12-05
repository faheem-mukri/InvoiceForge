'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  User,
  Building2,
  CreditCard,
  FileText,
  Bell,
  ShieldCheck,
  Palette,
  Upload,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  Sparkles,
  Banknote,
  Landmark,
  QrCode,
  Globe,
  Link2,
  Receipt,
} from 'lucide-react';

import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { userApi, businessApi, paymentSettingsApi, authApi } from '@/lib/api';

import PageHeader from '@/components/ui/PageHeader';
import Card from '@/components/ui/Card';
import Avatar from '@/components/ui/Avatar';
import Input from '@/components/ui/Input';
import PasswordInput from '@/components/ui/PasswordInput';
import Select from '@/components/ui/Select';
import Textarea from '@/components/ui/Textarea';
import Button from '@/components/ui/Button';
import Toggle from '@/components/ui/Toggle';
import Spinner from '@/components/ui/Spinner';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { SkeletonCards } from '@/components/ui/Skeleton';
import { START_TOUR_EVENT } from '@/components/onboarding/WelcomeTour';
import {
  CURRENCY_LABELS,
  REGIONS,
  SUPPORTED_CURRENCIES,
  getRegionByCode,
  inferRegionCodeFromCurrency,
} from '@/lib/regions';

const SECTIONS = [
  { id: 'profile', label: 'Profile', subtitle: 'Name & account info', icon: User },
  { id: 'business', label: 'Business Info', subtitle: 'Branding, tax IDs & logo', icon: Building2 },
  { id: 'payments', label: 'Payment Methods', subtitle: 'Bank, UPI, Stripe, PayPal…', icon: CreditCard },
  { id: 'defaults', label: 'Invoice Defaults', subtitle: 'Currency, tax & terms', icon: FileText },
  { id: 'notifications', label: 'Notifications', subtitle: 'Payment & reminder alerts', icon: Bell },
  { id: 'security', label: 'Security', subtitle: 'Password, 2FA & deletion', icon: ShieldCheck },
  { id: 'appearance', label: 'Appearance', subtitle: 'Theme & product tour', icon: Palette },
];

function StatusPill({ tone = 'neutral', children }) {
  const styles = {
    success: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 ring-emerald-200 dark:ring-emerald-900',
    warning: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 ring-amber-200 dark:ring-amber-900',
    info: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 ring-blue-200 dark:ring-blue-900',
    neutral: 'bg-muted text-muted-foreground ring-border',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ring-1 ring-inset ${styles[tone]}`}>
      {children}
    </span>
  );
}

function PaymentMethodCard({ icon: Icon, title, description, enabled, onToggle, badge, children }) {
  return (
    <div
      className={`rounded-lg border transition-colors ${
        enabled
          ? 'border-primary/40 bg-primary/[0.02]'
          : 'border-border bg-card'
      }`}
    >
      <div className="p-4 flex items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
              enabled
                ? 'bg-primary/10 text-primary'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            <Icon size={16} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-foreground">{title}</span>
              {badge}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
          </div>
        </div>
        <Toggle checked={enabled} onChange={onToggle} />
      </div>

      {enabled && children && (
        <div className="px-4 pb-4 pt-3 border-t border-border/70 space-y-4">
          {children}
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  const { user, token, loading: authLoading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const router = useRouter();

  const [active, setActive] = useState('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const [profile, setProfile] = useState({ firstName: '', lastName: '', email: '', authProvider: 'LOCAL', role: 'USER' });
  const [business, setBusiness] = useState(null);
  const [pay, setPay] = useState(null);
  const [rpForm, setRpForm] = useState({ open: false, keyId: '', keySecret: '', webhookSecret: '' });
  const [ppForm, setPpForm] = useState({ open: false, clientId: '', clientSecret: '', webhookId: '', mode: 'sandbox' });
  const [wiseForm, setWiseForm] = useState({ open: false, apiToken: '' });
  const [notif, setNotif] = useState({ notifyOnPaid: true, notifyReminders: false });
  const [pwd, setPwd] = useState({ current: '', next: '', confirm: '' });
  const [twoFa, setTwoFa] = useState({ enabled: false, setup: null, code: '' });
  const [del, setDel] = useState({ open: false, password: '', working: false });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const tab = sp.get('tab');
    if (tab && SECTIONS.some((s) => s.id === tab)) {
      setActive(tab);
    }
  }, []);

  function selectTab(id) {
    setActive(id);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', id);
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }

  useEffect(() => {
    if (authLoading) return;
    if (!token) {
      router.replace('/login');
      return;
    }
    (async () => {
      try {
        const [me, ps, biz] = await Promise.all([
          userApi.me(token),
          paymentSettingsApi.get(token),
          businessApi.get(token).catch(() => null),
        ]);
        setProfile({
          firstName: me.data.firstName || '',
          lastName: me.data.lastName || '',
          email: me.data.email || '',
          authProvider: me.data.authProvider || 'LOCAL',
          role: me.data.role || user?.role || 'USER',
        });
        setBusiness(biz?.data || me.data.business || {});
        setPay(ps.data);
        setRpForm((f) => ({ ...f, keyId: ps.data?.razorpay_key_id || '' }));
        setPpForm((f) => ({
          ...f,
          clientId: ps.data?.paypal_client_id || '',
          mode: ps.data?.paypal_mode || 'sandbox',
        }));
        setNotif({
          notifyOnPaid: me.data.notifyOnPaid !== false,
          notifyReminders: !!me.data.notifyReminders,
        });
        setTwoFa((t) => ({ ...t, enabled: !!me.data.twoFactorEnabled }));

        const returningFromStripe =
          typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('stripe');
        if (ps.data.stripe_account_id || returningFromStripe) {
          try {
            const st = await paymentSettingsApi.stripeStatus(token);
            setPay((p) => ({
              ...p,
              stripe_account_id: st.data.stripe_account_id,
              stripe_connection_status: st.data.stripe_connection_status,
            }));
            if (returningFromStripe) {
              window.history.replaceState({}, '', `${window.location.pathname}?tab=payments`);
              setActive('payments');
              if (st.data.stripe_connection_status === 'CONNECTED') {
                toast.success('Stripe account connected — online payments are live.');
              } else {
                toast.info('Stripe onboarding is still pending. Finish it to accept online payments.');
              }
            }
          } catch {
            /* non-fatal */
          }
        }
      } catch (err) {
        if (err.status === 401) router.replace('/login');
        else toast.error(err.message || 'Could not load settings.');
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, token]);

  const enabledMethodCount = useMemo(() => {
    if (!pay) return 0;
    return [
      pay.cash_enabled,
      pay.bank_enabled,
      pay.upi_enabled,
      pay.stripe_enabled && pay.stripe_connection_status === 'CONNECTED',
      pay.paypal_enabled,
      pay.wise_enabled,
      pay.razorpay_enabled,
      pay.cheque_enabled,
      pay.custom_link_enabled,
    ].filter(Boolean).length;
  }, [pay]);

  function setB(field, value) {
    setBusiness((p) => ({ ...p, [field]: value }));
  }
  function setP(field, value) {
    setPay((p) => ({ ...p, [field]: value }));
  }

  async function saveProfile(e) {
    e.preventDefault();
    setSaving('profile');
    try {
      await userApi.update(token, { firstName: profile.firstName, lastName: profile.lastName });
      toast.success('Profile saved.');
    } catch (err) {
      toast.error(err.message || 'Could not save profile.');
    } finally {
      setSaving('');
    }
  }

  const MAX_LOGO_BYTES = 512 * 1024;

  async function uploadLogoFile(file) {
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      toast.error('Logo must be a PNG or JPEG image.');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast.error('Logo must be smaller than 512 KB.');
      return;
    }

    setSaving('logo');
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(new Error('Could not read that file.'));
        reader.readAsDataURL(file);
      });

      const res = await businessApi.update(token, {
        logo_data: base64,
        logo_mime: file.type,
      });
      setBusiness(res.data);
      toast.success('Logo updated.');
    } catch (err) {
      toast.error(err.message || 'Could not upload logo.');
    } finally {
      setSaving('');
    }
  }

  function handleLogoFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    uploadLogoFile(file);
  }

  async function removeLogo() {
    setSaving('logo');
    try {
      const res = await businessApi.update(token, { logo_data: null, logo_mime: null });
      setBusiness(res.data);
      toast.success('Logo removed.');
    } catch (err) {
      toast.error(err.message || 'Could not remove logo.');
    } finally {
      setSaving('');
    }
  }

  async function saveBusiness(e) {
    e.preventDefault();
    setSaving('business');
    try {
      const res = await businessApi.update(token, {
        business_name: business.business_name,
        business_email: business.business_email,
        business_phone: business.business_phone,
        business_address: business.business_address,
        website: business.website,
        gst_number: business.gst_number,
        tax_id: business.tax_id,
        brand_color: business.brand_color || '#0f172a',
        invoice_template: business.invoice_template || 'CLASSIC',
      });
      setBusiness(res.data);
      toast.success('Business profile saved.');
    } catch (err) {
      toast.error(err.message || 'Could not save business profile.');
    } finally {
      setSaving('');
    }
  }

  async function saveDefaults(e) {
    e.preventDefault();
    setSaving('defaults');
    try {
      const res = await businessApi.update(token, {
        default_currency: business.default_currency,
        invoice_prefix: business.invoice_prefix,
        default_tax_type: business.default_tax_type || 'NONE',
        default_tax_rate: Number(business.default_tax_rate || 0),
        default_payment_terms: business.default_payment_terms || '',
        default_notes: business.default_notes || '',
        default_terms: business.default_terms || '',
      });
      setBusiness(res.data);
      if (pay) {
        const ps = await paymentSettingsApi.update(token, { default_method: pay.default_method || null });
        setPay(ps.data);
      }
      toast.success('Invoice defaults saved.');
    } catch (err) {
      toast.error(err.message || 'Could not save defaults.');
    } finally {
      setSaving('');
    }
  }

  async function savePayments(e) {
    e.preventDefault();
    setSaving('payments');
    try {
      const res = await paymentSettingsApi.update(token, {
        cash_enabled: pay.cash_enabled,
        bank_enabled: pay.bank_enabled,
        upi_enabled: pay.upi_enabled,
        stripe_enabled: pay.stripe_enabled,
        paypal_enabled: pay.paypal_enabled,
        wise_enabled: pay.wise_enabled,
        razorpay_enabled: pay.razorpay_enabled,
        cheque_enabled: pay.cheque_enabled,
        custom_link_enabled: pay.custom_link_enabled,
        bank_name: pay.bank_name,
        account_holder_name: pay.account_holder_name,
        account_number: pay.account_number,
        ifsc_swift_code: pay.ifsc_swift_code,
        branch_name: pay.branch_name,
        account_type: pay.account_type,
        upi_id: pay.upi_id,
        upi_merchant_name: pay.upi_merchant_name,
        paypal_email: pay.paypal_email,
        paypal_link: pay.paypal_link,
        wise_account_holder: pay.wise_account_holder,
        wise_email: pay.wise_email,
        wise_iban: pay.wise_iban,
        wise_routing: pay.wise_routing,
        razorpay_payment_link: pay.razorpay_payment_link,
        cheque_payable_to: pay.cheque_payable_to,
        custom_link_label: pay.custom_link_label,
        custom_link_url: pay.custom_link_url,
        portal_default_gateway: pay.portal_default_gateway || null,
      });
      setPay(res.data);
      toast.success('Payment settings saved.');
    } catch (err) {
      toast.error(err.message || 'Could not save payment settings.');
    } finally {
      setSaving('');
    }
  }

  async function connectStripe() {
    setSaving('stripe');
    try {
      const res = await paymentSettingsApi.stripeConnect(token);
      if (res.data?.url) window.location.href = res.data.url;
    } catch (err) {
      if (err.code === 'STRIPE_CONNECT_UNAVAILABLE') {
        toast.error('Stripe Connect needs to be enabled on the platform Stripe account before businesses can connect. (Dashboard → Connect.)');
      } else {
        toast.error(err.message || 'Could not start Stripe onboarding.');
      }
    } finally {
      setSaving('');
    }
  }

  async function disconnectStripe() {
    setSaving('stripe-disconnect');
    try {
      const res = await paymentSettingsApi.stripeDisconnect(token);
      setPay(res.data);
      toast.success('Stripe account disconnected.');
    } catch (err) {
      toast.error(err.message || 'Could not disconnect Stripe.');
    } finally {
      setSaving('');
    }
  }

  async function connectRazorpayAccount() {
    setSaving('razorpay-connect');
    try {
      const res = await paymentSettingsApi.razorpayConnect(token, {
        keyId: rpForm.keyId,
        keySecret: rpForm.keySecret,
        webhookSecret: rpForm.webhookSecret,
        razorpayPaymentLink: pay?.razorpay_payment_link,
      });
      setPay(res.data);
      setRpForm((f) => ({ ...f, open: false, keySecret: '', webhookSecret: '' }));
      toast.success('Razorpay account verified and connected.');
    } catch (err) {
      toast.error(err.message || 'Could not connect Razorpay account.');
    } finally {
      setSaving('');
    }
  }

  async function disconnectRazorpayAccount() {
    setSaving('razorpay-disconnect');
    try {
      const res = await paymentSettingsApi.razorpayDisconnect(token);
      setPay(res.data);
      setRpForm({ open: false, keyId: '', keySecret: '', webhookSecret: '' });
      toast.success('Razorpay account disconnected.');
    } catch (err) {
      toast.error(err.message || 'Could not disconnect Razorpay.');
    } finally {
      setSaving('');
    }
  }

  async function connectPayPalAccount() {
    setSaving('paypal-connect');
    try {
      const res = await paymentSettingsApi.paypalConnect(token, {
        clientId: ppForm.clientId,
        clientSecret: ppForm.clientSecret,
        webhookId: ppForm.webhookId,
        mode: ppForm.mode,
        paypalEmail: pay?.paypal_email,
        paypalLink: pay?.paypal_link,
      });
      setPay(res.data);
      setPpForm((f) => ({ ...f, open: false, clientSecret: '', webhookId: '' }));
      toast.success('PayPal account verified and connected.');
    } catch (err) {
      toast.error(err.message || 'Could not connect PayPal account.');
    } finally {
      setSaving('');
    }
  }

  async function disconnectPayPalAccount() {
    setSaving('paypal-disconnect');
    try {
      const res = await paymentSettingsApi.paypalDisconnect(token);
      setPay(res.data);
      setPpForm({ open: false, clientId: '', clientSecret: '', webhookId: '', mode: 'sandbox' });
      toast.success('PayPal account disconnected.');
    } catch (err) {
      toast.error(err.message || 'Could not disconnect PayPal.');
    } finally {
      setSaving('');
    }
  }

  async function connectWiseAccount() {
    setSaving('wise-connect');
    try {
      const res = await paymentSettingsApi.wiseConnect(token, { apiToken: wiseForm.apiToken });
      setPay(res.data);
      setWiseForm({ open: false, apiToken: '' });
      toast.success('Wise account verified and connected.');
    } catch (err) {
      toast.error(err.message || 'Could not connect Wise account.');
    } finally {
      setSaving('');
    }
  }

  async function disconnectWiseAccount() {
    setSaving('wise-disconnect');
    try {
      const res = await paymentSettingsApi.wiseDisconnect(token);
      setPay(res.data);
      setWiseForm({ open: false, apiToken: '' });
      toast.success('Wise API disconnected.');
    } catch (err) {
      toast.error(err.message || 'Could not disconnect Wise.');
    } finally {
      setSaving('');
    }
  }

  async function saveNotifications(e) {
    e.preventDefault();
    setSaving('notifications');
    try {
      await userApi.update(token, {
        notifyOnPaid: notif.notifyOnPaid,
        notifyReminders: notif.notifyReminders,
      });
      toast.success('Notification preferences saved.');
    } catch (err) {
      toast.error(err.message || 'Could not save notifications.');
    } finally {
      setSaving('');
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    if (pwd.next.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    if (pwd.next !== pwd.confirm) {
      toast.error('New passwords do not match.');
      return;
    }
    setSaving('security');
    try {
      await authApi.changePassword(token, pwd.current, pwd.next);
      setPwd({ current: '', next: '', confirm: '' });
      toast.success('Password updated.');
    } catch (err) {
      toast.error(err.message || 'Could not change password.');
    } finally {
      setSaving('');
    }
  }

  async function startTwoFa() {
    setSaving('2fa-setup');
    try {
      const res = await authApi.twoFactorSetup();
      setTwoFa((t) => ({ ...t, setup: res.data, code: '' }));
    } catch (err) {
      toast.error(err.message || 'Could not start 2FA setup.');
    } finally {
      setSaving('');
    }
  }

  async function confirmTwoFa(e) {
    e.preventDefault();
    setSaving('2fa-enable');
    try {
      await authApi.twoFactorEnable(twoFa.code.trim());
      setTwoFa({ enabled: true, setup: null, code: '' });
      toast.success('Two-factor authentication enabled.');
    } catch (err) {
      toast.error(err.message || 'Invalid code.');
    } finally {
      setSaving('');
    }
  }

  async function disableTwoFa(e) {
    e.preventDefault();
    setSaving('2fa-disable');
    try {
      await authApi.twoFactorDisable(twoFa.code.trim());
      setTwoFa({ enabled: false, setup: null, code: '' });
      toast.success('Two-factor authentication disabled.');
    } catch (err) {
      toast.error(err.message || 'Invalid code.');
    } finally {
      setSaving('');
    }
  }

  async function handleDeleteAccount() {
    setDel((d) => ({ ...d, working: true }));
    try {
      await authApi.deleteAccount(token, del.password);
      toast.success('Your account is scheduled for deletion. Log in within 30 days to restore it.');
      setDel({ open: false, password: '', working: false });
      await logout();
    } catch (err) {
      toast.error(err.message || 'Could not delete account.');
      setDel((d) => ({ ...d, working: false }));
    }
  }

  if (authLoading || loading) {
    return (
      <div className="space-y-6">
        <SkeletonCards count={2} />
      </div>
    );
  }

  const nextNumberPreview = `${business?.invoice_prefix || 'INV'}-${String((business?.invoice_counter || 0) + 1).padStart(4, '0')}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure your personal profile, business branding, payment channels, and security."
      />

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
        {/* Section navigation */}
        <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0 lg:sticky lg:top-4">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const isActive = active === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => selectTab(s.id)}
                className={`flex items-center gap-3 text-left whitespace-nowrap lg:whitespace-normal px-3 py-2 rounded-lg transition-colors shrink-0 ${
                  isActive
                    ? 'bg-primary/10 text-primary ring-1 ring-inset ring-primary/25'
                    : 'text-muted-foreground hover:bg-card hover:text-foreground'
                }`}
              >
                <Icon size={16} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{s.label}</span>
                    {s.id === 'payments' && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                        {enabledMethodCount}
                      </span>
                    )}
                    {s.id === 'security' && (
                      <span
                        className={`w-2 h-2 rounded-full ${twoFa.enabled ? 'bg-emerald-500' : 'bg-amber-400'}`}
                        title={twoFa.enabled ? '2FA enabled' : '2FA disabled'}
                      />
                    )}
                  </div>
                  <p className="hidden lg:block text-xs text-muted-foreground truncate mt-0.5">
                    {s.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="max-w-3xl space-y-6">
          {/* PROFILE */}
          {active === 'profile' && (
            <form onSubmit={saveProfile}>
              <Card className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-gray-100 dark:border-slate-800">
                  <div className="flex items-center gap-4">
                    <Avatar name={`${profile.firstName} ${profile.lastName}`.trim() || profile.email} size="lg" />
                    <div>
                      <h2 className="text-base font-semibold text-gray-900 dark:text-white">
                        {`${profile.firstName} ${profile.lastName}`.trim() || profile.email}
                      </h2>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{profile.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill tone="info">
                      {profile.authProvider === 'GOOGLE' ? 'Google Sign-In' : 'Email & Password'}
                    </StatusPill>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="First Name"
                    value={profile.firstName}
                    onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
                    placeholder="Priya"
                  />
                  <Input
                    label="Last Name"
                    value={profile.lastName}
                    onChange={(e) => setProfile({ ...profile, lastName: e.target.value })}
                    placeholder="Sharma"
                  />
                </div>
                <Input
                  label="Account Email"
                  value={profile.email}
                  disabled
                  hint="Your login email cannot be changed here."
                />

                <div className="flex justify-end pt-2 border-t border-gray-100 dark:border-slate-800">
                  <Button type="submit" disabled={saving === 'profile'}>
                    {saving === 'profile' ? <Spinner size={16} /> : 'Save Profile'}
                  </Button>
                </div>
              </Card>
            </form>
          )}

          {/* BUSINESS INFO */}
          {active === 'business' && business && (
            <div className="space-y-6">
              {/* Live Header Preview */}
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Live Invoice Header Preview ({(business.invoice_template || 'CLASSIC').toLowerCase()})
                  </span>
                  <span className="font-mono text-xs text-muted-foreground">
                    Next #: {nextNumberPreview}
                  </span>
                </div>
                <div
                  className={`rounded-lg border overflow-hidden ${
                    (business.invoice_template || 'CLASSIC') === 'MODERN'
                      ? 'text-white border-transparent'
                      : 'bg-white text-slate-900 border-slate-200'
                  }`}
                  style={
                    (business.invoice_template || 'CLASSIC') === 'MODERN'
                      ? { backgroundColor: business.brand_color || '#0f172a' }
                      : undefined
                  }
                >
                  {(business.invoice_template || 'CLASSIC') === 'CLASSIC' && (
                    <div className="h-1 w-full" style={{ backgroundColor: business.brand_color || '#0f172a' }} />
                  )}
                  <div className="p-4 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      {business.logo_data && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`data:${business.logo_mime || 'image/png'};base64,${business.logo_data}`}
                          alt="Business logo"
                          className="max-h-10 max-w-[140px] object-contain mb-2 bg-white/95 rounded p-0.5"
                        />
                      )}
                      <p className="font-semibold text-sm">
                        {business.business_name || 'Your Business Name'}
                      </p>
                      <p
                        className={`text-xs ${
                          (business.invoice_template || 'CLASSIC') === 'MODERN'
                            ? 'text-white/80'
                            : 'text-slate-500'
                        }`}
                      >
                        {[business.business_email, business.business_phone].filter(Boolean).join(' · ') || 'email@business.com'}
                      </p>
                      {business.gst_number && (
                        <p
                          className={`text-[11px] mt-0.5 ${
                            (business.invoice_template || 'CLASSIC') === 'MODERN'
                              ? 'text-white/75'
                              : 'text-slate-400'
                          }`}
                        >
                          GST/VAT: {business.gst_number}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className="text-sm font-bold tracking-tight"
                        style={
                          (business.invoice_template || 'CLASSIC') === 'CLASSIC'
                            ? { color: business.brand_color || '#0f172a' }
                            : undefined
                        }
                      >
                        {(business.invoice_template || 'CLASSIC') === 'MINIMAL' ? 'Invoice' : 'INVOICE'}
                      </span>
                      <p
                        className={`text-[11px] font-mono ${
                          (business.invoice_template || 'CLASSIC') === 'MODERN'
                            ? 'text-white/80'
                            : 'text-slate-400'
                        }`}
                      >
                        {nextNumberPreview}
                      </p>
                    </div>
                  </div>
                </div>
              </Card>

              <form onSubmit={saveBusiness}>
                <Card className="space-y-5">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">Business Information</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Automatically inserted onto every new invoice and generated PDF.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input label="Business Name" value={business.business_name || ''} onChange={(e) => setB('business_name', e.target.value)} placeholder="Acme Studio LLC" />
                    <Input label="Business Email" type="email" value={business.business_email || ''} onChange={(e) => setB('business_email', e.target.value)} hint="Used as Reply-To on emailed invoices." />
                    <Input label="Phone" value={business.business_phone || ''} onChange={(e) => setB('business_phone', e.target.value)} />
                    <Input label="Website" value={business.website || ''} onChange={(e) => setB('website', e.target.value)} placeholder="https://example.com" />
                    <Input label="GST / VAT Number" value={business.gst_number || ''} onChange={(e) => setB('gst_number', e.target.value)} />
                    <Input label="Tax ID" value={business.tax_id || ''} onChange={(e) => setB('tax_id', e.target.value)} />
                  </div>

                  <Textarea label="Business Address" value={business.business_address || ''} onChange={(e) => setB('business_address', e.target.value)} rows={2} />

                  {/* Brand Accent Color */}
                  <div className="space-y-2 border-t border-gray-100 dark:border-slate-800 pt-5">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Invoice Brand Accent Color
                    </label>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Applied to the top accent bar and headings on your invoice preview and exported PDFs.
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {['#0f172a', '#2563eb', '#059669', '#7c3aed', '#d97706', '#dc2626'].map((swatch) => {
                        const selected = (business.brand_color || '#0f172a').toLowerCase() === swatch;
                        return (
                          <button
                            key={swatch}
                            type="button"
                            onClick={() => setB('brand_color', swatch)}
                            aria-label={`Select accent color ${swatch}`}
                            className={`w-7 h-7 rounded-full border-2 transition-transform ${
                              selected ? 'border-foreground scale-110' : 'border-transparent hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch }}
                          />
                        );
                      })}
                      <div className="flex items-center gap-2 ml-2">
                        <input
                          type="color"
                          value={/^#[0-9a-fA-F]{6}$/.test(business.brand_color || '') ? business.brand_color : '#0f172a'}
                          onChange={(e) => setB('brand_color', e.target.value)}
                          aria-label="Custom brand color"
                          className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent p-0.5"
                        />
                        <span className="text-xs font-mono text-muted-foreground">
                          {business.brand_color || '#0f172a'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Invoice Template Selector */}
                  <div className="space-y-2 border-t border-gray-100 dark:border-slate-800 pt-5">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Invoice PDF &amp; Preview Template
                    </label>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Choose the layout style applied to generated PDFs and live previews.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      {[
                        {
                          id: 'CLASSIC',
                          name: 'Classic',
                          desc: 'Top accent bar and crisp traditional header',
                        },
                        {
                          id: 'MODERN',
                          name: 'Modern',
                          desc: 'Full-width colored header banner with white typography',
                        },
                        {
                          id: 'MINIMAL',
                          name: 'Minimal',
                          desc: 'Clean monochrome typography and subtle hairlines',
                        },
                      ].map((tpl) => {
                        const activeTpl = (business.invoice_template || 'CLASSIC') === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => setB('invoice_template', tpl.id)}
                            className={`text-left rounded-lg border p-3 transition-colors ${
                              activeTpl
                                ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                : 'border-border hover:border-foreground/30'
                            }`}
                          >
                            <p className="text-sm font-semibold text-foreground">{tpl.name}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">{tpl.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Logo dropzone */}
                  <div className="space-y-2 border-t border-gray-100 dark:border-slate-800 pt-5">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Business Logo
                    </label>
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                        uploadLogoFile(e.dataTransfer.files?.[0]);
                      }}
                      className={`rounded-xl border-2 border-dashed p-4 flex flex-col sm:flex-row items-center gap-4 transition-colors ${
                        dragOver
                          ? 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                          : 'border-gray-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="w-28 h-20 shrink-0 rounded-lg border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden">
                        {business.logo_data ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`data:${business.logo_mime || 'image/png'};base64,${business.logo_data}`}
                            alt="Business logo preview"
                            className="max-w-full max-h-full object-contain"
                          />
                        ) : (
                          <span className="text-xs text-gray-400">No logo</span>
                        )}
                      </div>
                      <div className="flex-1 text-center sm:text-left space-y-2">
                        <p className="text-xs text-gray-600 dark:text-gray-300">
                          Drag &amp; drop a PNG or JPEG logo here, or browse from your device (max 512 KB).
                        </p>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 text-xs font-medium cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors">
                            <Upload size={14} />
                            {saving === 'logo' ? 'Uploading…' : 'Choose image'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg"
                              onChange={handleLogoFile}
                              disabled={saving === 'logo'}
                              className="sr-only"
                            />
                          </label>
                          {business.logo_data && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={removeLogo}
                              disabled={saving === 'logo'}
                            >
                              Remove logo
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-gray-100 dark:border-slate-800">
                    <Button type="submit" disabled={saving === 'business'}>
                      {saving === 'business' ? <Spinner size={16} /> : 'Save Business Info'}
                    </Button>
                  </div>
                </Card>
              </form>
            </div>
          )}

          {/* PAYMENT METHODS */}
          {active === 'payments' && pay && (
            <form onSubmit={savePayments}>
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">Payment Methods</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Toggle the methods you accept. Details are saved once and snapshotted onto each invoice.
                    </p>
                  </div>
                  <StatusPill tone="info">{enabledMethodCount} active</StatusPill>
                </div>

                <div className="space-y-3">
                  <PaymentMethodCard
                    icon={Banknote}
                    title="Cash"
                    description="Accept cash or in-person settlements."
                    enabled={!!pay.cash_enabled}
                    onToggle={(v) => setP('cash_enabled', v)}
                    badge={pay.cash_enabled ? <StatusPill tone="success">Ready</StatusPill> : null}
                  />

                  <PaymentMethodCard
                    icon={Landmark}
                    title="Bank Transfer"
                    description="Include bank account, IFSC/SWIFT, and branch instructions on invoices."
                    enabled={!!pay.bank_enabled}
                    onToggle={(v) => setP('bank_enabled', v)}
                    badge={
                      pay.bank_enabled ? (
                        pay.account_number ? (
                          <StatusPill tone="success">Configured</StatusPill>
                        ) : (
                          <StatusPill tone="warning">Add account details</StatusPill>
                        )
                      ) : null
                    }
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input label="Bank Name" value={pay.bank_name || ''} onChange={(e) => setP('bank_name', e.target.value)} />
                      <Input label="Account Holder Name" value={pay.account_holder_name || ''} onChange={(e) => setP('account_holder_name', e.target.value)} />
                      <Input label="Account Number" value={pay.account_number || ''} onChange={(e) => setP('account_number', e.target.value)} />
                      <Input label="IFSC / SWIFT Code" value={pay.ifsc_swift_code || ''} onChange={(e) => setP('ifsc_swift_code', e.target.value)} />
                      <Input label="Branch Name" value={pay.branch_name || ''} onChange={(e) => setP('branch_name', e.target.value)} />
                      <Input label="Account Type" value={pay.account_type || ''} onChange={(e) => setP('account_type', e.target.value)} placeholder="Checking / Current" />
                    </div>
                  </PaymentMethodCard>

                  <PaymentMethodCard
                    icon={QrCode}
                    title="UPI (with Auto QR Code)"
                    description="Embeds a scannable UPI QR code directly onto generated and emailed PDF invoices."
                    enabled={!!pay.upi_enabled}
                    onToggle={(v) => setP('upi_enabled', v)}
                    badge={
                      pay.upi_enabled ? (
                        pay.upi_id ? (
                          <StatusPill tone="success">QR Ready</StatusPill>
                        ) : (
                          <StatusPill tone="warning">Add UPI ID</StatusPill>
                        )
                      ) : null
                    }
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input label="UPI ID" value={pay.upi_id || ''} onChange={(e) => setP('upi_id', e.target.value)} placeholder="merchant@upi" />
                      <Input label="Merchant Name" value={pay.upi_merchant_name || ''} onChange={(e) => setP('upi_merchant_name', e.target.value)} />
                    </div>
                    <p className="text-xs text-blue-600 dark:text-blue-400">
                      Tip: Adding your UPI ID automatically generates a scannable UPI QR code directly on every PDF invoice.
                    </p>
                  </PaymentMethodCard>

                  <PaymentMethodCard
                    icon={CreditCard}
                    title="Stripe"
                    description="Direct card checkout deposited into your own Stripe account."
                    enabled={!!pay.stripe_enabled}
                    onToggle={(v) => setP('stripe_enabled', v)}
                    badge={
                      pay.stripe_connection_status === 'CONNECTED' ? (
                        <StatusPill tone="success">Connected</StatusPill>
                      ) : pay.stripe_available === false ? (
                        <StatusPill tone="warning">Unavailable</StatusPill>
                      ) : pay.stripe_connection_status === 'PENDING' ? (
                        <StatusPill tone="warning">Onboarding pending</StatusPill>
                      ) : pay.stripe_enabled ? (
                        <StatusPill tone="warning">Not connected</StatusPill>
                      ) : null
                    }
                  >
                    {pay.stripe_connection_status === 'CONNECTED' ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1.5">
                          <CheckCircle2 size={15} />
                          Connected ({pay.stripe_account_id}). Invoices auto-mark Paid via Stripe checkout & webhooks.
                        </p>
                        <Button type="button" size="sm" variant="secondary" onClick={disconnectStripe} disabled={saving === 'stripe-disconnect'}>
                          {saving === 'stripe-disconnect' ? <Spinner size={14} /> : 'Disconnect'}
                        </Button>
                      </div>
                    ) : pay.stripe_available === false ? (
                      <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
                        <p className="font-medium text-foreground">Stripe is not enabled on this server yet</p>
                        <p>
                          Connect <strong className="text-foreground">PayPal Business</strong>, <strong className="text-foreground">Wise</strong>, or <strong className="text-foreground">Razorpay</strong> below—or turn on <strong className="text-foreground">UPI QR Code</strong> payments instead.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Connect your Stripe account so online payments settle straight to your balance. Card data never touches InvoiceForge.
                        </p>
                        <Button type="button" size="sm" variant="secondary" onClick={connectStripe} disabled={saving === 'stripe'}>
                          {saving === 'stripe' ? <Spinner size={14} /> : 'Connect with Stripe'}
                        </Button>
                      </div>
                    )}
                  </PaymentMethodCard>

                  <PaymentMethodCard
                    icon={Link2}
                    title="Razorpay (UPI, Cards & Netbanking)"
                    description="Connect your Razorpay account for instant checkout links & automatic invoice settlement."
                    enabled={!!pay.razorpay_enabled}
                    onToggle={(v) => setP('razorpay_enabled', v)}
                    badge={
                      pay.razorpay_connection_status === 'CONNECTED' ? (
                        <StatusPill tone="success">Connected</StatusPill>
                      ) : pay.razorpay_enabled && pay.razorpay_payment_link ? (
                        <StatusPill tone="info">Static Link Only</StatusPill>
                      ) : pay.razorpay_enabled ? (
                        <StatusPill tone="warning">Connect account</StatusPill>
                      ) : null
                    }
                  >
                    {pay.razorpay_connection_status === 'CONNECTED' ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1.5">
                            <CheckCircle2 size={15} />
                            Razorpay Connected (<span className="font-mono">{pay.razorpay_key_id}</span>). Live checkout & auto-settlement active.
                          </p>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => setRpForm((f) => ({ ...f, open: !f.open }))}
                            >
                              {rpForm.open ? 'Close' : 'Update Keys'}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={disconnectRazorpayAccount}
                              disabled={saving === 'razorpay-disconnect'}
                            >
                              {saving === 'razorpay-disconnect' ? <Spinner size={14} /> : 'Disconnect'}
                            </Button>
                          </div>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-[11px] text-muted-foreground space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-foreground">Razorpay Webhook URL</span>
                            <button
                              type="button"
                              onClick={() => {
                                const url = `${window.location.origin}/api/webhooks/razorpay`;
                                navigator.clipboard?.writeText(url);
                                toast.success('Razorpay webhook URL copied.');
                              }}
                              className="text-primary font-medium hover:underline"
                            >
                              Copy URL
                            </button>
                          </div>
                          <code className="block font-mono text-[11px] break-all text-foreground">
                            {typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/razorpay` : '/api/webhooks/razorpay'}
                          </code>
                          <p>Events: <span className="font-mono">payment_link.paid, payment.captured, order.paid, payment.failed, refund.processed</span></p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Connect your Razorpay account using your API Key ID & Key Secret so customers get dynamic checkout links and invoices update automatically.
                        </p>
                        {!rpForm.open && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => setRpForm((f) => ({ ...f, open: true }))}
                          >
                            Connect Razorpay Account
                          </Button>
                        )}
                      </div>
                    )}

                    {rpForm.open && (
                      <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Input
                            label="Razorpay Key ID"
                            value={rpForm.keyId}
                            onChange={(e) => setRpForm({ ...rpForm, keyId: e.target.value })}
                            placeholder="rzp_live_... or rzp_test_..."
                          />
                          <Input
                            label={pay.has_razorpay_secret ? 'Key Secret (leave blank to keep current)' : 'Razorpay Key Secret'}
                            type="password"
                            value={rpForm.keySecret}
                            onChange={(e) => setRpForm({ ...rpForm, keySecret: e.target.value })}
                            placeholder="••••••••••••"
                          />
                        </div>
                        <Input
                          label="Webhook Secret (optional, for instant async webhooks)"
                          type="password"
                          value={rpForm.webhookSecret}
                          onChange={(e) => setRpForm({ ...rpForm, webhookSecret: e.target.value })}
                          placeholder="whsec_..."
                        />
                        <div className="flex justify-end gap-2">
                          <Button type="button" size="sm" variant="secondary" onClick={() => setRpForm((f) => ({ ...f, open: false }))}>
                            Cancel
                          </Button>
                          <Button type="button" size="sm" onClick={connectRazorpayAccount} disabled={saving === 'razorpay-connect'}>
                            {saving === 'razorpay-connect' ? <Spinner size={14} /> : 'Verify & Connect Razorpay'}
                          </Button>
                        </div>
                      </div>
                    )}

                    <Input
                      label="Static Razorpay Link Fallback (optional)"
                      value={pay.razorpay_payment_link || ''}
                      onChange={(e) => setP('razorpay_payment_link', e.target.value)}
                      placeholder="https://rzp.io/l/..."
                    />
                  </PaymentMethodCard>

                  <PaymentMethodCard
                    icon={Globe}
                    title="PayPal Business"
                    description="Connect your PayPal Business REST app for one-click PayPal checkout & auto-updates."
                    enabled={!!pay.paypal_enabled}
                    onToggle={(v) => setP('paypal_enabled', v)}
                    badge={
                      pay.paypal_connection_status === 'CONNECTED' ? (
                        <StatusPill tone="success">Connected ({pay.paypal_mode || 'sandbox'})</StatusPill>
                      ) : pay.paypal_enabled && (pay.paypal_email || pay.paypal_link) ? (
                        <StatusPill tone="info">Manual Link Only</StatusPill>
                      ) : pay.paypal_enabled ? (
                        <StatusPill tone="warning">Connect account</StatusPill>
                      ) : null
                    }
                  >
                    {pay.paypal_connection_status === 'CONNECTED' ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1.5">
                            <CheckCircle2 size={15} />
                            PayPal Connected ({pay.paypal_mode || 'sandbox'}). Orders auto-capture and mark invoices Paid.
                          </p>
                          <div className="flex items-center gap-2">
                            <Button type="button" size="sm" variant="secondary" onClick={() => setPpForm((f) => ({ ...f, open: !f.open }))}>
                              {ppForm.open ? 'Close' : 'Update Credentials'}
                            </Button>
                            <Button type="button" size="sm" variant="secondary" onClick={disconnectPayPalAccount} disabled={saving === 'paypal-disconnect'}>
                              {saving === 'paypal-disconnect' ? <Spinner size={14} /> : 'Disconnect'}
                            </Button>
                          </div>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-[11px] text-muted-foreground space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-medium text-foreground">PayPal Webhook URL</span>
                            <button
                              type="button"
                              onClick={() => {
                                const url = `${window.location.origin}/api/webhooks/paypal`;
                                navigator.clipboard?.writeText(url);
                                toast.success('PayPal webhook URL copied.');
                              }}
                              className="text-primary font-medium hover:underline"
                            >
                              Copy URL
                            </button>
                          </div>
                          <code className="block font-mono text-[11px] break-all text-foreground">
                            {typeof window !== 'undefined' ? `${window.location.origin}/api/webhooks/paypal` : '/api/webhooks/paypal'}
                          </code>
                          <p>Events: <span className="font-mono">PAYMENT.CAPTURE.COMPLETED, PAYMENT.CAPTURE.DENIED, PAYMENT.CAPTURE.REFUNDED</span></p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Connect your PayPal Developer App credentials so customers can pay with PayPal and automatically settle invoices.
                        </p>
                        {!ppForm.open && (
                          <Button type="button" size="sm" variant="secondary" onClick={() => setPpForm((f) => ({ ...f, open: true }))}>
                            Connect PayPal Account
                          </Button>
                        )}
                      </div>
                    )}

                    {ppForm.open && (
                      <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <Select
                            label="Environment"
                            value={ppForm.mode}
                            onChange={(e) => setPpForm({ ...ppForm, mode: e.target.value })}
                            options={[
                              { value: 'sandbox', label: 'Sandbox (Testing)' },
                              { value: 'live', label: 'Live (Production)' },
                            ]}
                          />
                          <Input
                            label="PayPal Client ID"
                            value={ppForm.clientId}
                            onChange={(e) => setPpForm({ ...ppForm, clientId: e.target.value })}
                            placeholder="AaBbCc..."
                          />
                          <Input
                            label={pay.has_paypal_secret ? 'Client Secret (optional)' : 'PayPal Client Secret'}
                            type="password"
                            value={ppForm.clientSecret}
                            onChange={(e) => setPpForm({ ...ppForm, clientSecret: e.target.value })}
                            placeholder="••••••••••••"
                          />
                        </div>
                        <Input
                          label="Webhook ID (optional)"
                          value={ppForm.webhookId}
                          onChange={(e) => setPpForm({ ...ppForm, webhookId: e.target.value })}
                          placeholder="WH-..."
                        />
                        <div className="flex justify-end gap-2">
                          <Button type="button" size="sm" variant="secondary" onClick={() => setPpForm((f) => ({ ...f, open: false }))}>
                            Cancel
                          </Button>
                          <Button type="button" size="sm" onClick={connectPayPalAccount} disabled={saving === 'paypal-connect'}>
                            {saving === 'paypal-connect' ? <Spinner size={14} /> : 'Verify & Connect PayPal'}
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input label="PayPal Email (optional)" type="email" value={pay.paypal_email || ''} onChange={(e) => setP('paypal_email', e.target.value)} placeholder="payments@business.com" />
                      <Input label="PayPal.me Fallback Link (optional)" value={pay.paypal_link || ''} onChange={(e) => setP('paypal_link', e.target.value)} placeholder="https://paypal.me/yourhandle" />
                    </div>
                  </PaymentMethodCard>

                  <PaymentMethodCard
                    icon={Globe}
                    title="Wise"
                    description="Connect your Wise profile via API token or enter IBAN/routing details manually."
                    enabled={!!pay.wise_enabled}
                    onToggle={(v) => setP('wise_enabled', v)}
                    badge={
                      pay.wise_connection_status === 'CONNECTED' ? (
                        <StatusPill tone="success">API Connected</StatusPill>
                      ) : pay.wise_enabled && (pay.wise_iban || pay.wise_email) ? (
                        <StatusPill tone="success">Configured</StatusPill>
                      ) : null
                    }
                  >
                    {pay.wise_connection_status === 'CONNECTED' ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
                        <p className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1.5">
                          <CheckCircle2 size={15} />
                          Wise Profile Connected (ID: {pay.wise_profile_id}).
                        </p>
                        <Button type="button" size="sm" variant="secondary" onClick={disconnectWiseAccount} disabled={saving === 'wise-disconnect'}>
                          {saving === 'wise-disconnect' ? <Spinner size={14} /> : 'Disconnect API'}
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-2 pb-2">
                        {!wiseForm.open ? (
                          <Button type="button" size="sm" variant="secondary" onClick={() => setWiseForm((f) => ({ ...f, open: true }))}>
                            Connect Wise API Token (Optional)
                          </Button>
                        ) : (
                          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-800/50 border border-gray-200 dark:border-slate-700 space-y-3">
                            <Input
                              label="Wise Personal/Business API Token"
                              type="password"
                              value={wiseForm.apiToken}
                              onChange={(e) => setWiseForm({ ...wiseForm, apiToken: e.target.value })}
                              placeholder="••••••••-••••-••••-••••-••••••••••••"
                            />
                            <div className="flex justify-end gap-2">
                              <Button type="button" size="sm" variant="secondary" onClick={() => setWiseForm({ open: false, apiToken: '' })}>
                                Cancel
                              </Button>
                              <Button type="button" size="sm" onClick={connectWiseAccount} disabled={saving === 'wise-connect'}>
                                {saving === 'wise-connect' ? <Spinner size={14} /> : 'Verify & Connect Wise'}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input label="Account Holder" value={pay.wise_account_holder || ''} onChange={(e) => setP('wise_account_holder', e.target.value)} />
                      <Input label="Wise Email" type="email" value={pay.wise_email || ''} onChange={(e) => setP('wise_email', e.target.value)} />
                      <Input label="IBAN / Account Number" value={pay.wise_iban || ''} onChange={(e) => setP('wise_iban', e.target.value)} />
                      <Input label="Routing / BIC" value={pay.wise_routing || ''} onChange={(e) => setP('wise_routing', e.target.value)} />
                    </div>
                  </PaymentMethodCard>

                  <PaymentMethodCard
                    icon={Receipt}
                    title="Cheque"
                    description="Display payable-to instructions for cheque payments."
                    enabled={!!pay.cheque_enabled}
                    onToggle={(v) => setP('cheque_enabled', v)}
                  >
                    <Input label="Payable To" value={pay.cheque_payable_to || ''} onChange={(e) => setP('cheque_payable_to', e.target.value)} placeholder="Your Business LLC" />
                  </PaymentMethodCard>

                  <PaymentMethodCard
                    icon={Link2}
                    title="Custom Payment Link"
                    description="Add Square, Venmo, Zelle, or any hosted HTTPS payment URL."
                    enabled={!!pay.custom_link_enabled}
                    onToggle={(v) => setP('custom_link_enabled', v)}
                    badge={pay.custom_link_enabled && pay.custom_link_url ? <StatusPill tone="success">Configured</StatusPill> : null}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Input label="Method Label" value={pay.custom_link_label || ''} onChange={(e) => setP('custom_link_label', e.target.value)} placeholder="e.g. Square, Pay Online" />
                      <Input label="Payment URL" value={pay.custom_link_url || ''} onChange={(e) => setP('custom_link_url', e.target.value)} placeholder="https://..." />
                    </div>
                  </PaymentMethodCard>
                </div>

                <div className="flex justify-end pt-3 border-t border-gray-100 dark:border-slate-800">
                  <Button type="submit" disabled={saving === 'payments'}>
                    {saving === 'payments' ? <Spinner size={16} /> : 'Save Payment Settings'}
                  </Button>
                </div>
              </Card>
            </form>
          )}

          {/* INVOICE DEFAULTS */}
          {active === 'defaults' && business && (
            <form onSubmit={saveDefaults}>
              <Card className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">Invoice Defaults</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Pre-fills new drafts in the Invoice Editor so you can bill faster.
                    </p>
                  </div>
                  <StatusPill tone="info">Next: {nextNumberPreview}</StatusPill>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Select
                    label="Country / Region"
                    value={inferRegionCodeFromCurrency(business.default_currency || 'USD')}
                    onChange={(e) => {
                      const preset = getRegionByCode(e.target.value);
                      if (!preset) return;
                      setBusiness((b) => ({
                        ...b,
                        default_currency: preset.currency,
                        ...(b.default_tax_type === 'NONE' || !b.default_tax_type
                          ? {
                              default_tax_type: preset.taxType,
                              default_tax_rate: preset.taxRate,
                            }
                          : {}),
                      }));
                    }}
                    hint="Sets your default billing currency automatically."
                    options={[
                      ...REGIONS.map((r) => ({
                        value: r.code,
                        label: `${r.name} (${r.currency})`,
                      })),
                      { value: 'OTHER', label: 'Other Region' },
                    ]}
                  />
                  <Select
                    label="Default Currency"
                    value={business.default_currency || 'USD'}
                    onChange={(e) => setB('default_currency', e.target.value)}
                    options={SUPPORTED_CURRENCIES.map((c) => ({
                      value: c,
                      label: CURRENCY_LABELS[c] || c,
                    }))}
                  />
                  <Input
                    label="Invoice Prefix"
                    value={business.invoice_prefix || ''}
                    onChange={(e) => setB('invoice_prefix', e.target.value)}
                    placeholder="INV"
                  />
                  <Select
                    label="Default Payment Method"
                    value={pay?.default_method || ''}
                    onChange={(e) => setP('default_method', e.target.value)}
                    options={[
                      { value: '', label: 'None' },
                      { value: 'CASH', label: 'Cash' },
                      { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
                      { value: 'UPI', label: 'UPI' },
                      { value: 'ONLINE', label: 'Stripe' },
                      { value: 'PAYPAL', label: 'PayPal' },
                      { value: 'WISE', label: 'Wise' },
                      { value: 'RAZORPAY', label: 'Razorpay' },
                      { value: 'CHEQUE', label: 'Cheque' },
                      { value: 'PAYMENT_LINK', label: 'Custom Link' },
                    ]}
                  />
                  <Select
                    label="Default Tax Type"
                    value={business.default_tax_type || 'NONE'}
                    onChange={(e) => setB('default_tax_type', e.target.value)}
                    options={[
                      { value: 'NONE', label: 'No tax' },
                      { value: 'GST', label: 'GST' },
                      { value: 'VAT', label: 'VAT' },
                      { value: 'SALES', label: 'Sales Tax' },
                      { value: 'CUSTOM', label: 'Custom' },
                    ]}
                  />
                  <Input
                    label="Default Tax Rate %"
                    type="number"
                    min="0"
                    step="0.01"
                    value={business.default_tax_rate ?? ''}
                    onChange={(e) => setB('default_tax_rate', e.target.value)}
                    disabled={(business.default_tax_type || 'NONE') === 'NONE'}
                  />
                  <Input
                    label="Default Payment Terms"
                    value={business.default_payment_terms || ''}
                    onChange={(e) => setB('default_payment_terms', e.target.value)}
                    placeholder="e.g. Net 15"
                  />
                </div>

                <Textarea
                  label="Default Notes"
                  value={business.default_notes || ''}
                  onChange={(e) => setB('default_notes', e.target.value)}
                  rows={2}
                  placeholder="Thank you for your business."
                />
                <Textarea
                  label="Default Terms & Conditions"
                  value={business.default_terms || ''}
                  onChange={(e) => setB('default_terms', e.target.value)}
                  rows={2}
                  placeholder="Late payments may incur additional charges."
                />

                <div className="flex justify-end pt-2 border-t border-gray-100 dark:border-slate-800">
                  <Button type="submit" disabled={saving === 'defaults'}>
                    {saving === 'defaults' ? <Spinner size={16} /> : 'Save Defaults'}
                  </Button>
                </div>
              </Card>
            </form>
          )}

          {/* NOTIFICATIONS */}
          {active === 'notifications' && (
            <form onSubmit={saveNotifications}>
              <Card className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-gray-900 dark:text-white">Email Notifications</h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Control automated alerts for you and your clients.
                  </p>
                </div>

                <div className="rounded-xl border border-gray-200 dark:border-slate-800 p-4 space-y-1">
                  <div className="flex items-center gap-2 mb-1">
                    <StatusPill tone="success">Active</StatusPill>
                  </div>
                  <Toggle
                    label="Email me when an invoice is paid"
                    description="Receive an instant email whenever a customer completes a Stripe payment or an invoice is marked paid."
                    checked={notif.notifyOnPaid}
                    onChange={(v) => setNotif((n) => ({ ...n, notifyOnPaid: v }))}
                  />
                </div>

                <div className="rounded-xl border border-gray-200 dark:border-slate-800 p-4 space-y-1">
                  <div className="flex items-center gap-2 mb-1">
                    <StatusPill tone="info">Manual trigger live · Auto-cron soon</StatusPill>
                  </div>
                  <Toggle
                    label="Overdue payment reminders"
                    description="Opt in to automatic reminders for overdue invoices (you can also send reminders anytime from any sent/overdue invoice)."
                    checked={notif.notifyReminders}
                    onChange={(v) => setNotif((n) => ({ ...n, notifyReminders: v }))}
                  />
                </div>

                <div className="flex justify-end pt-2 border-t border-gray-100 dark:border-slate-800">
                  <Button type="submit" disabled={saving === 'notifications'}>
                    {saving === 'notifications' ? <Spinner size={16} /> : 'Save Preferences'}
                  </Button>
                </div>
              </Card>
            </form>
          )}

          {/* SECURITY */}
          {active === 'security' && (
            <div className="space-y-6">
              {profile.authProvider === 'LOCAL' ? (
                <form onSubmit={changePassword}>
                  <Card className="space-y-4">
                    <div>
                      <h2 className="text-base font-semibold text-gray-900 dark:text-white">Change Password</h2>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Signed in as {profile.email}.</p>
                    </div>
                    <PasswordInput
                      label="Current Password"
                      value={pwd.current}
                      onChange={(e) => setPwd({ ...pwd, current: e.target.value })}
                      autoComplete="current-password"
                      required
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <PasswordInput
                        label="New Password"
                        value={pwd.next}
                        onChange={(e) => setPwd({ ...pwd, next: e.target.value })}
                        placeholder="Min. 8 characters"
                        autoComplete="new-password"
                        required
                      />
                      <PasswordInput
                        label="Confirm New Password"
                        value={pwd.confirm}
                        onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })}
                        autoComplete="new-password"
                        required
                      />
                    </div>
                    <div className="flex justify-end pt-2 border-t border-gray-100 dark:border-slate-800">
                      <Button type="submit" disabled={saving === 'security'}>
                        {saving === 'security' ? <Spinner size={16} /> : 'Update Password'}
                      </Button>
                    </div>
                  </Card>
                </form>
              ) : (
                <Card className="flex items-start gap-3">
                  <AlertCircle size={18} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-gray-900 dark:text-white">Managed by Google Sign-In</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      Your account ({profile.email}) authenticates with Google, so there is no separate local password to manage.
                    </p>
                  </div>
                </Card>
              )}

              <Card className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900 dark:text-white">Two-Factor Authentication (TOTP)</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Require a 6-digit authenticator code (Google Authenticator, Authy, 1Password) when signing in.
                    </p>
                  </div>
                  <StatusPill tone={twoFa.enabled ? 'success' : 'warning'}>
                    {twoFa.enabled ? 'Enabled' : 'Disabled'}
                  </StatusPill>
                </div>

                {twoFa.enabled ? (
                  <form onSubmit={disableTwoFa} className="space-y-3 pt-2 border-t border-gray-100 dark:border-slate-800">
                    <Input
                      label="Enter a current 6-digit code to disable 2FA"
                      value={twoFa.code}
                      onChange={(e) => setTwoFa({ ...twoFa, code: e.target.value })}
                      placeholder="123456"
                      inputMode="numeric"
                      required
                    />
                    <div className="flex justify-end">
                      <Button type="submit" variant="danger" disabled={saving === '2fa-disable'}>
                        {saving === '2fa-disable' ? <Spinner size={16} /> : 'Disable 2FA'}
                      </Button>
                    </div>
                  </form>
                ) : twoFa.setup ? (
                  <form onSubmit={confirmTwoFa} className="space-y-4 pt-2 border-t border-gray-100 dark:border-slate-800">
                    <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-4 items-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={twoFa.setup.qr} alt="2FA QR code" className="w-40 h-40 rounded-xl border border-gray-200 dark:border-slate-700 bg-white p-2" />
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-gray-700 dark:text-gray-200">
                          Step 1: Scan the QR code with your authenticator app
                        </p>
                        <p className="text-xs text-gray-400 break-all">
                          Or enter manually: <span className="font-mono text-gray-600 dark:text-gray-300">{twoFa.setup.secret}</span>
                        </p>
                        <p className="text-xs font-medium text-gray-700 dark:text-gray-200 pt-1">
                          Step 2: Enter the 6-digit code below to activate
                        </p>
                        <Input
                          label="Verification Code"
                          value={twoFa.code}
                          onChange={(e) => setTwoFa({ ...twoFa, code: e.target.value })}
                          placeholder="123456"
                          inputMode="numeric"
                          required
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="secondary" onClick={() => setTwoFa({ ...twoFa, setup: null, code: '' })}>Cancel</Button>
                      <Button type="submit" disabled={saving === '2fa-enable'}>
                        {saving === '2fa-enable' ? <Spinner size={16} /> : 'Verify & Enable 2FA'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div>
                    <Button type="button" variant="secondary" onClick={startTwoFa} disabled={saving === '2fa-setup'}>
                      {saving === '2fa-setup' ? <Spinner size={16} /> : 'Set Up Two-Factor Auth'}
                    </Button>
                  </div>
                )}
              </Card>

              <Card className="space-y-3 border-red-200 dark:border-red-900/50">
                <div>
                  <h2 className="text-sm font-semibold text-red-600 dark:text-red-400">Danger Zone</h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Schedule your account for deletion. Your invoices, clients, payment settings, and history are kept for <strong>30 days</strong>, during which you can restore everything by logging back in. After 30 days, data is permanently purged.
                  </p>
                </div>
                <div>
                  <Button type="button" variant="danger" onClick={() => setDel({ open: true, password: '', working: false })}>
                    Delete Account
                  </Button>
                </div>
              </Card>
            </div>
          )}

          {/* APPEARANCE */}
          {active === 'appearance' && (
            <div className="space-y-6">
              <Card className="space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-gray-900 dark:text-white">Theme</h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Choose how InvoiceForge looks on this device.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => theme !== 'light' && toggleTheme()}
                    className={`text-left rounded-xl border p-4 transition-all ${
                      theme === 'light'
                        ? 'border-blue-600 ring-2 ring-blue-500/20 bg-blue-50/30 dark:bg-blue-950/20'
                        : 'border-gray-200 dark:border-slate-800 hover:border-gray-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="h-16 rounded-lg bg-gray-50 border border-gray-200 p-2.5 flex flex-col justify-between mb-3">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-600" />
                        <span className="h-2 w-16 rounded bg-gray-300" />
                      </div>
                      <div className="h-5 rounded bg-white border border-gray-200" />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
                        <Sun size={15} /> Light
                      </span>
                      {theme === 'light' && <StatusPill tone="info">Active</StatusPill>}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => theme !== 'dark' && toggleTheme()}
                    className={`text-left rounded-xl border p-4 transition-all ${
                      theme === 'dark'
                        ? 'border-blue-600 ring-2 ring-blue-500/20 bg-blue-50/30 dark:bg-blue-950/20'
                        : 'border-gray-200 dark:border-slate-800 hover:border-gray-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="h-16 rounded-lg bg-slate-950 border border-slate-800 p-2.5 flex flex-col justify-between mb-3">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                        <span className="h-2 w-16 rounded bg-slate-700" />
                      </div>
                      <div className="h-5 rounded bg-slate-900 border border-slate-800" />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
                        <Moon size={15} /> Dark
                      </span>
                      {theme === 'dark' && <StatusPill tone="info">Active</StatusPill>}
                    </div>
                  </button>
                </div>
              </Card>

              <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Guided Workspace Setup</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      Re-open the setup wizard to change region, currency, business defaults, or payout methods.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => window.dispatchEvent(new Event(START_TOUR_EVENT))}
                >
                  Launch Setup Wizard
                </Button>
              </Card>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={del.open}
        onClose={() => setDel({ open: false, password: '', working: false })}
        onConfirm={handleDeleteAccount}
        title="Delete your account?"
        confirmLabel="Schedule deletion"
        variant="danger"
        loading={del.working}
        description={
          <div className="space-y-3">
            <p>
              Your account will be scheduled for deletion and you&apos;ll be signed out. Your data —
              invoices, clients, payment settings, and history — is kept for <strong>30 days</strong>.
              Change your mind? Just log back in within those 30 days and everything is restored.
              After 30 days it is permanently erased.
            </p>
            {profile.authProvider === 'LOCAL' && (
              <PasswordInput
                label="Confirm your password"
                value={del.password}
                onChange={(e) => setDel((d) => ({ ...d, password: e.target.value }))}
                autoComplete="current-password"
              />
            )}
          </div>
        }
      />
    </div>
  );
}
