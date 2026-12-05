'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Globe,
  Building2,
  CreditCard,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Check,
  X,
  Upload,
} from 'lucide-react';

import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { businessApi, paymentSettingsApi } from '@/lib/api';
import {
  CURRENCY_LABELS,
  PAYMENT_METHOD_CATALOG,
  REGIONS,
  SUPPORTED_CURRENCIES,
  getRegionByCode,
  guessUserRegionCode,
  inferRegionCodeFromCurrency,
} from '@/lib/regions';
import { cn } from '@/lib/utils';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import PasswordInput from '@/components/ui/PasswordInput';
import Select from '@/components/ui/Select';
import Textarea from '@/components/ui/Textarea';
import Checkbox from '@/components/ui/Checkbox';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';

const STORAGE_PREFIX = 'invoiceforge:tutorial:';
const AUTO_SHOW_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const START_TOUR_EVENT = 'invoiceforge:start-tour';
export const SETUP_UPDATED_EVENT = 'invoiceforge:setup-updated';

const STEP_META = [
  { id: 'region', title: 'Region & Currency', icon: Globe },
  { id: 'business', title: 'Business Profile', icon: Building2 },
  { id: 'payments', title: 'Where You Receive Money', icon: CreditCard },
  { id: 'finish', title: 'Review & Launch', icon: CheckCircle2 },
];

export default function WelcomeTour() {
  const { user, token, loading } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedDone, setSavedDone] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Region, Currency & Regional Tax
  const [regionCode, setRegionCode] = useState('US');
  const [currency, setCurrency] = useState('USD');
  const [applyRegionalTax, setApplyRegionalTax] = useState(true);
  const [taxType, setTaxType] = useState('NONE');
  const [taxRate, setTaxRate] = useState('0');

  // Step 2: Business Identity & Invoice Numbering
  const [businessName, setBusinessName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [invoicePrefix, setInvoicePrefix] = useState('INV');
  const [paymentTerms, setPaymentTerms] = useState('Net 15');
  const [logoData, setLogoData] = useState(null);
  const [logoMime, setLogoMime] = useState(null);
  const [brandColor, setBrandColor] = useState('#0f172a');

  // Step 3: Primary Payout Destination & Method Details
  const [primaryMethod, setPrimaryMethod] = useState('ONLINE');
  const [upiId, setUpiId] = useState('');
  const [upiName, setUpiName] = useState('');
  const [alsoEnableUpi, setAlsoEnableUpi] = useState(false);

  const [razorpayLink, setRazorpayLink] = useState('');
  const [razorpayKeyId, setRazorpayKeyId] = useState('');
  const [razorpayKeySecret, setRazorpayKeySecret] = useState('');

  const [paypalEmail, setPaypalEmail] = useState('');
  const [paypalLink, setPaypalLink] = useState('');

  const [wiseHolder, setWiseHolder] = useState('');
  const [wiseEmail, setWiseEmail] = useState('');
  const [wiseIban, setWiseIban] = useState('');
  const [wiseRouting, setWiseRouting] = useState('');

  const [bankName, setBankName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscSwift, setIfscSwift] = useState('');
  const [cashEnabled, setCashEnabled] = useState(true);
  const [stripeAvailable, setStripeAvailable] = useState(true);

  const storageKey = user?.id ? STORAGE_PREFIX + user.id : null;
  const activeRegion = getRegionByCode(regionCode);

  // Order payment options so regionally recommended methods appear first.
  const orderedPaymentChoices = useMemo(() => {
    const recommendedSet = new Set(activeRegion?.recommendedMethods || ['ONLINE', 'PAYPAL']);
    return [...PAYMENT_METHOD_CATALOG]
      .map((item) => ({ ...item, recommended: recommendedSet.has(item.id) }))
      .sort((a, b) => Number(b.recommended) - Number(a.recommended));
  }, [activeRegion]);

  const hydrateFromAccount = useCallback(async () => {
    const guessed = guessUserRegionCode();
    const guessedPreset = getRegionByCode(guessed);

    let biz = null;
    let pay = null;
    if (token) {
      try {
        const [bRes, pRes] = await Promise.all([
          businessApi.get(token).catch(() => null),
          paymentSettingsApi.get(token).catch(() => null),
        ]);
        biz = bRes?.data || null;
        pay = pRes?.data || null;
      } catch {
        // Ignore network errors and use smart regional defaults
      }
    }

    const existingCur = biz?.default_currency;
    const hasCustomBiz = Boolean(biz?.business_name?.trim());
    let resolvedRegion = guessedPreset;

    if (hasCustomBiz && existingCur) {
      const inferred = inferRegionCodeFromCurrency(existingCur);
      resolvedRegion = getRegionByCode(inferred);
      setRegionCode(inferred);
      setCurrency(existingCur);
      setTaxType(biz.default_tax_type || 'NONE');
      setTaxRate(String(biz.default_tax_rate ?? 0));
      setApplyRegionalTax(biz.default_tax_type && biz.default_tax_type !== 'NONE');
    } else {
      const code = guessedPreset ? guessedPreset.code : 'US';
      setRegionCode(code);
      setCurrency(guessedPreset?.currency || 'USD');
      setTaxType(guessedPreset?.taxType || 'NONE');
      setTaxRate(String(guessedPreset?.taxRate ?? 0));
      setApplyRegionalTax(Boolean(guessedPreset?.taxRate));
    }

    const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
    setBusinessName(biz?.business_name || fullName || '');
    setBusinessEmail(biz?.business_email || user?.email || '');
    setBusinessPhone(biz?.business_phone || '');
    setBusinessAddress(biz?.business_address || '');
    setTaxNumber(biz?.gst_number || biz?.tax_id || '');
    setInvoicePrefix(biz?.invoice_prefix || 'INV');
    setPaymentTerms(biz?.default_payment_terms || 'Net 15');
    setLogoData(biz?.logo_data || null);
    setLogoMime(biz?.logo_mime || null);
    setBrandColor(biz?.brand_color || '#0f172a');

    const isStripeEnabledServer = pay?.stripe_available !== false;
    setStripeAvailable(isStripeEnabledServer);

    // Choose initial payment destination from saved settings or regional default.
    const savedPrimary = pay?.default_method || biz?.default_payment_method;
    let initialPrimary = savedPrimary || resolvedRegion?.defaultPrimaryMethod || 'ONLINE';
    if (!isStripeEnabledServer && initialPrimary === 'ONLINE') {
      initialPrimary = resolvedRegion?.code === 'IN' ? 'UPI' : 'PAYPAL';
    }
    setPrimaryMethod(initialPrimary);

    setUpiId(pay?.upi_id || '');
    setUpiName(pay?.upi_merchant_name || '');
    setAlsoEnableUpi(Boolean(pay?.upi_enabled));
    setRazorpayLink(pay?.razorpay_payment_link || '');
    setRazorpayKeyId(pay?.razorpay_key_id || '');
    setRazorpayKeySecret('');
    setPaypalEmail(pay?.paypal_email || '');
    setPaypalLink(pay?.paypal_link || '');
    setWiseHolder(pay?.wise_account_holder || '');
    setWiseEmail(pay?.wise_email || '');
    setWiseIban(pay?.wise_iban || '');
    setWiseRouting(pay?.wise_routing || '');
    setBankName(pay?.bank_name || '');
    setAccountHolder(pay?.account_holder_name || '');
    setAccountNumber(pay?.account_number || '');
    setIfscSwift(pay?.ifsc_swift_code || '');
    setCashEnabled(pay ? Boolean(pay.cash_enabled) : true);
  }, [token, user]);

  // Auto-open for recently created accounts whose business profile is still blank.
  useEffect(() => {
    if (loading || !user?.id || !token || typeof window === 'undefined') return;
    if (localStorage.getItem(STORAGE_PREFIX + user.id)) return;

    const created = user.createdAt ? new Date(user.createdAt).getTime() : null;
    const recent = created == null || Date.now() - created < AUTO_SHOW_MAX_AGE_MS;
    if (!recent) return;

    let cancelled = false;
    (async () => {
      const bizRes = await businessApi.get(token).catch(() => null);
      if (cancelled) return;
      if (bizRes?.data?.business_name?.trim()) {
        localStorage.setItem(STORAGE_PREFIX + user.id, '1');
        return;
      }
      await hydrateFromAccount();
      if (!cancelled) {
        setStep(0);
        setSavedDone(false);
        setOpen(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loading, user, token, hydrateFromAccount]);

  // Manual re-launch via Dashboard Checklist or Settings -> Launch Setup Wizard.
  useEffect(() => {
    function start() {
      hydrateFromAccount().then(() => {
        setStep(0);
        setError('');
        setSavedDone(false);
        setOpen(true);
      });
    }
    window.addEventListener(START_TOUR_EVENT, start);
    return () => window.removeEventListener(START_TOUR_EVENT, start);
  }, [hydrateFromAccount]);

  const dismiss = useCallback(
    (navigateTo) => {
      if (storageKey) localStorage.setItem(storageKey, '1');
      setOpen(false);
      if (navigateTo) router.push(navigateTo);
    },
    [storageKey, router]
  );

  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key === 'Escape' && !saving) dismiss();
    }
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, saving, dismiss]);

  function handleTourLogoFile(file) {
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      toast.error('Logo must be a PNG or JPEG image.');
      return;
    }
    if (file.size > 512 * 1024) {
      toast.error('Logo must be smaller than 512 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setLogoData(base64);
      setLogoMime(file.type);
    };
    reader.readAsDataURL(file);
  }

  function handleRegionSelect(nextCode) {
    setRegionCode(nextCode);
    const preset = getRegionByCode(nextCode);
    if (!preset) return;
    setCurrency(preset.currency);
    if (applyRegionalTax) {
      setTaxType(preset.taxType);
      setTaxRate(String(preset.taxRate));
    }
    // Automatically align the suggested primary payout method with the chosen region.
    setPrimaryMethod(preset.defaultPrimaryMethod || 'ONLINE');
    setAlsoEnableUpi(nextCode === 'IN');
  }

  function handleApplyRegionalTaxToggle(checked) {
    const val = Boolean(checked);
    setApplyRegionalTax(val);
    const preset = getRegionByCode(regionCode);
    if (val && preset) {
      setTaxType(preset.taxType);
      setTaxRate(String(preset.taxRate));
    } else if (!val) {
      setTaxType('NONE');
      setTaxRate('0');
    }
  }

  function validateStep(currentStep) {
    setError('');
    if (currentStep === 1 && !businessName.trim()) {
      setError('Enter your business or freelance name so it appears on your invoices.');
      return false;
    }
    if (currentStep === 2) {
      if ((primaryMethod === 'UPI' || alsoEnableUpi) && upiId.trim() && !upiId.includes('@')) {
        setError('Enter a valid UPI ID (for example: name@okicici or business@upi).');
        return false;
      }
      if (
        primaryMethod === 'RAZORPAY' &&
        ((razorpayKeyId.trim() && !razorpayKeySecret.trim()) ||
          (!razorpayKeyId.trim() && razorpayKeySecret.trim()))
      ) {
        setError('Enter both Razorpay Key ID and Key Secret to connect API keys, or leave both blank to add them later.');
        return false;
      }
    }
    return true;
  }

  function handleNext() {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(STEP_META.length - 1, s + 1));
  }

  async function handleSaveSetup() {
    if (!token) return;
    setError('');
    setSaving(true);
    try {
      const isIndia = regionCode === 'IN';
      const cleanedPrefix = (invoicePrefix || 'INV').trim().toUpperCase().slice(0, 12) || 'INV';

      const bizPayload = {
        business_name: businessName.trim() || null,
        business_email: businessEmail.trim() || null,
        business_phone: businessPhone.trim() || null,
        business_address: businessAddress.trim() || null,
        gst_number: isIndia ? taxNumber.trim() || null : undefined,
        tax_id: !isIndia ? taxNumber.trim() || null : undefined,
        default_currency: currency || 'USD',
        default_payment_method: primaryMethod,
        invoice_prefix: cleanedPrefix,
        default_tax_type: applyRegionalTax ? taxType : 'NONE',
        default_tax_rate: applyRegionalTax ? Number(taxRate) || 0 : 0,
        default_payment_terms: paymentTerms.trim() || null,
        logo_data: logoData,
        logo_mime: logoMime,
        brand_color: brandColor || '#0f172a',
      };

      const enableUpi = primaryMethod === 'UPI' || alsoEnableUpi;
      const enableRazorpay = primaryMethod === 'RAZORPAY';
      const enableStripe = primaryMethod === 'ONLINE';
      const enablePaypal = primaryMethod === 'PAYPAL';
      const enableWise = primaryMethod === 'WISE';
      const enableBank = primaryMethod === 'BANK_TRANSFER';

      const onlineFallback = ['ONLINE', 'RAZORPAY', 'PAYPAL'].includes(primaryMethod)
        ? primaryMethod
        : enableRazorpay
        ? 'RAZORPAY'
        : null;

      const payPayload = {
        default_method: primaryMethod,
        portal_default_gateway: onlineFallback,
        cash_enabled: Boolean(cashEnabled || primaryMethod === 'CASH'),
        upi_enabled: enableUpi,
        upi_id: upiId.trim() || null,
        upi_merchant_name: upiName.trim() || businessName.trim() || null,
        razorpay_enabled: enableRazorpay,
        razorpay_payment_link: razorpayLink.trim() || null,
        stripe_enabled: enableStripe,
        paypal_enabled: enablePaypal,
        paypal_email: paypalEmail.trim() || null,
        paypal_link: paypalLink.trim() || null,
        wise_enabled: enableWise,
        wise_account_holder: wiseHolder.trim() || businessName.trim() || null,
        wise_email: wiseEmail.trim() || null,
        wise_iban: wiseIban.trim() || null,
        wise_routing: wiseRouting.trim() || null,
        bank_enabled: enableBank,
        bank_name: bankName.trim() || null,
        account_holder_name: accountHolder.trim() || businessName.trim() || null,
        account_number: accountNumber.trim() || null,
        ifsc_swift_code: ifscSwift.trim() || null,
      };

      const saves = [
        businessApi.update(token, bizPayload),
        paymentSettingsApi.update(token, payPayload),
      ];

      if (enableRazorpay && razorpayKeyId.trim() && razorpayKeySecret.trim()) {
        saves.push(
          paymentSettingsApi.connectRazorpay(token, {
            keyId: razorpayKeyId.trim(),
            keySecret: razorpayKeySecret.trim(),
          })
        );
      }

      await Promise.all(saves);

      if (storageKey) localStorage.setItem(storageKey, '1');
      window.dispatchEvent(new Event(SETUP_UPDATED_EVENT));
      toast.success(`Workspace configured (${currency} · ${primaryMethod.replace('_', ' ')}).`);
      setSavedDone(true);
    } catch (err) {
      setError(err.message || 'Could not save workspace setup.');
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  const CurrentIcon = STEP_META[step].icon;
  const isFirst = step === 0;
  const isLast = step === STEP_META.length - 1;
  const selectedMethodInfo = PAYMENT_METHOD_CATALOG.find((m) => m.id === primaryMethod);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-[1px]"
        onClick={() => !saving && dismiss()}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Account setup wizard"
        className="relative w-full max-w-2xl bg-card text-foreground rounded-xl shadow-2xl border border-border overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-border bg-muted/20">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <CurrentIcon size={18} />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Step {step + 1} of {STEP_META.length}
              </p>
              <h2 className="text-base font-semibold text-foreground">{STEP_META[step].title}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => !saving && dismiss()}
            aria-label="Close setup wizard"
            className="w-8 h-8 rounded-md flex items-center justify-center text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Step progress bar */}
        <div className="grid grid-cols-4 gap-1 px-6 pt-3">
          {STEP_META.map((s, idx) => (
            <div
              key={s.id}
              className={`h-1 rounded-full transition-colors ${
                idx <= step ? 'bg-primary' : 'bg-muted'
              }`}
            />
          ))}
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-4">
          {error && <Alert variant="error">{error}</Alert>}

          {step === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground leading-relaxed">
                Select your country or operating region to automatically configure your default currency, regional tax preset, and recommended payout methods.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Select
                  label="Country / Region"
                  value={regionCode}
                  onChange={(e) => handleRegionSelect(e.target.value)}
                  options={[
                    ...REGIONS.map((r) => ({
                      value: r.code,
                      label: `${r.name} (${r.currency})`,
                    })),
                    { value: 'OTHER', label: 'Other Region (Custom currency)' },
                  ]}
                />

                <Select
                  label="Default Currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  options={SUPPORTED_CURRENCIES.map((c) => ({
                    value: c,
                    label: CURRENCY_LABELS[c] || c,
                  }))}
                />
              </div>

              <div className="rounded-lg border border-border bg-muted/25 p-3.5 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="wizard-regional-tax"
                    checked={applyRegionalTax}
                    onCheckedChange={handleApplyRegionalTaxToggle}
                    className="mt-0.5"
                  />
                  <label htmlFor="wizard-regional-tax" className="text-xs leading-relaxed text-foreground cursor-pointer select-none">
                    <span className="font-medium">
                      Apply regional tax suggestion
                      {activeRegion ? ` (${activeRegion.taxType} ${activeRegion.taxRate}%)` : ''}
                    </span>
                    <span className="block text-muted-foreground mt-0.5">
                      Pre-fills tax type and rate on new drafts (customizable per invoice).
                    </span>
                  </label>
                </div>

                {applyRegionalTax && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <Select
                      label="Default Tax Type"
                      value={taxType}
                      onChange={(e) => setTaxType(e.target.value)}
                      options={[
                        { value: 'NONE', label: 'No Tax' },
                        { value: 'GST', label: 'GST' },
                        { value: 'VAT', label: 'VAT' },
                        { value: 'SALES', label: 'Sales Tax' },
                        { value: 'CUSTOM', label: 'Custom' },
                      ]}
                    />
                    <Input
                      label="Default Tax Rate (%)"
                      type="number"
                      min="0"
                      step="0.01"
                      value={taxRate}
                      onChange={(e) => setTaxRate(e.target.value)}
                      disabled={taxType === 'NONE'}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                These details appear on your generated PDF invoices.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Business / Studio Name *"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Acme Design Studio"
                  autoFocus
                />
                <Input
                  label="Business Email"
                  type="email"
                  value={businessEmail}
                  onChange={(e) => setBusinessEmail(e.target.value)}
                  placeholder="billing@company.com"
                />
                <Input
                  label="Phone Number"
                  value={businessPhone}
                  onChange={(e) => setBusinessPhone(e.target.value)}
                  placeholder={regionCode === 'IN' ? '+91 98765 43210' : '+1 (555) 123-4567'}
                />
                <Input
                  label={activeRegion?.taxIdLabel || 'Tax ID / Registration No.'}
                  value={taxNumber}
                  onChange={(e) => setTaxNumber(e.target.value)}
                  placeholder={activeRegion?.taxIdPlaceholder || 'Optional'}
                />
                <Input
                  label="Invoice Number Prefix"
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value)}
                  placeholder="INV"
                />
                <Input
                  label="Default Payment Terms"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  placeholder="Net 15"
                />
              </div>

              <Textarea
                label="Business Address"
                rows={2}
                value={businessAddress}
                onChange={(e) => setBusinessAddress(e.target.value)}
                placeholder="Street, City, State/Postal Code, Country"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-foreground">
                    Business Logo (optional)
                  </label>
                  <div className="flex items-center gap-3">
                    <div className="w-16 h-12 rounded-lg border border-border bg-secondary/40 flex items-center justify-center overflow-hidden shrink-0">
                      {logoData ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`data:${logoMime || 'image/png'};base64,${logoData}`}
                          alt="Business logo"
                          className="max-w-full max-h-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px] text-muted-foreground">No logo</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-border bg-background hover:bg-accent text-xs font-medium cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        Upload
                        <input
                          type="file"
                          accept="image/png,image/jpeg"
                          onChange={(e) => handleTourLogoFile(e.target.files?.[0])}
                          className="sr-only"
                        />
                      </label>
                      {logoData && (
                        <button
                          type="button"
                          onClick={() => {
                            setLogoData(null);
                            setLogoMime(null);
                          }}
                          className="text-xs text-muted-foreground hover:text-destructive"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-foreground">
                    PDF Accent Color
                  </label>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {['#0f172a', '#2563eb', '#059669', '#7c3aed', '#d97706'].map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => setBrandColor(swatch)}
                        aria-label={`Select color ${swatch}`}
                        className={cn(
                          'w-6 h-6 rounded-full border-2 transition-transform',
                          brandColor === swatch ? 'border-foreground scale-110' : 'border-transparent'
                        )}
                        style={{ backgroundColor: swatch }}
                      />
                    ))}
                    <input
                      type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : '#0f172a'}
                      onChange={(e) => setBrandColor(e.target.value)}
                      className="h-7 w-8 cursor-pointer rounded border border-border bg-transparent p-0.5"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Choose how you primarily want to receive money. New invoices default to this method automatically
                {activeRegion ? ` (tailored for ${activeRegion.name}).` : '.'}
              </p>

              {/* Primary Payment Method Selector Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {orderedPaymentChoices.map((choice) => {
                  const selected = primaryMethod === choice.id;
                  const unavailable = choice.id === 'ONLINE' && !stripeAvailable;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => setPrimaryMethod(choice.id)}
                      className={cn(
                        'text-left rounded-lg border p-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        unavailable
                          ? 'opacity-60 cursor-not-allowed border-border bg-muted/30'
                          : selected
                            ? 'border-primary bg-primary/5 ring-1 ring-primary'
                            : 'border-border bg-card hover:border-foreground/30'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-foreground">{choice.label}</span>
                        {unavailable ? (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                            Unavailable
                          </span>
                        ) : choice.recommended ? (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                            Recommended
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground leading-snug">
                        {unavailable
                          ? 'Stripe is not configured on this server yet. Connect PayPal or Wise, or use UPI payments instead.'
                          : choice.shortDesc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic configuration fields for selected payout mode */}
              {primaryMethod === 'UPI' && (
                <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-3">
                  <p className="text-xs font-semibold text-foreground">UPI QR Code Setup</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Your UPI ID (VPA)"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                    />
                    <Input
                      label="Payee Display Name"
                      value={upiName}
                      onChange={(e) => setUpiName(e.target.value)}
                      placeholder={businessName || 'Studio Name'}
                    />
                  </div>
                </div>
              )}

              {primaryMethod === 'RAZORPAY' && (
                <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-3">
                  <p className="text-xs font-semibold text-foreground">
                    Razorpay Setup (cards, UPI &amp; netbanking)
                  </p>
                  <Input
                    label="Razorpay.me Payment Link (optional quick link)"
                    value={razorpayLink}
                    onChange={(e) => setRazorpayLink(e.target.value)}
                    placeholder="https://rzp.io/l/yourname"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Razorpay Key ID (optional API connect)"
                      value={razorpayKeyId}
                      onChange={(e) => setRazorpayKeyId(e.target.value)}
                      placeholder="rzp_live_..."
                    />
                    <PasswordInput
                      label="Razorpay Key Secret"
                      value={razorpayKeySecret}
                      onChange={(e) => setRazorpayKeySecret(e.target.value)}
                      placeholder="Optional — connect later in Settings"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <Checkbox
                      id="wizard-also-upi"
                      checked={alsoEnableUpi}
                      onCheckedChange={(v) => setAlsoEnableUpi(Boolean(v))}
                    />
                    <label htmlFor="wizard-also-upi" className="text-xs text-muted-foreground cursor-pointer">
                      Also enable direct UPI QR codes on PDFs
                    </label>
                  </div>
                  {alsoEnableUpi && (
                    <Input
                      label="UPI ID (VPA)"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okicici"
                    />
                  )}
                </div>
              )}

              {primaryMethod === 'ONLINE' && (
                <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-1.5 text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground">
                    {stripeAvailable ? 'Stripe Selected' : 'Stripe Unavailable'}
                  </p>
                  <p>
                    {stripeAvailable
                      ? 'Stripe will be saved as your default payment mode. On the final screen you can jump straight to Settings to finish Stripe Connect onboarding in one click.'
                      : 'Stripe is not enabled on this server yet. Select PayPal Business, Wise, or UPI QR payments instead.'}
                  </p>
                </div>
              )}

              {primaryMethod === 'PAYPAL' && (
                <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-3">
                  <p className="text-xs font-semibold text-foreground">PayPal Business Setup</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="PayPal Business Email"
                      type="email"
                      value={paypalEmail}
                      onChange={(e) => setPaypalEmail(e.target.value)}
                      placeholder="payments@company.com"
                    />
                    <Input
                      label="PayPal.me Link (optional)"
                      value={paypalLink}
                      onChange={(e) => setPaypalLink(e.target.value)}
                      placeholder="https://paypal.me/yourstudio"
                    />
                  </div>
                </div>
              )}

              {primaryMethod === 'WISE' && (
                <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-3">
                  <p className="text-xs font-semibold text-foreground">Wise Transfer Setup</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Account Holder"
                      value={wiseHolder}
                      onChange={(e) => setWiseHolder(e.target.value)}
                      placeholder={businessName || 'Full Name / LLC'}
                    />
                    <Input
                      label="Wise Email"
                      type="email"
                      value={wiseEmail}
                      onChange={(e) => setWiseEmail(e.target.value)}
                      placeholder="wise@company.com"
                    />
                    <Input
                      label="IBAN / Account Number"
                      value={wiseIban}
                      onChange={(e) => setWiseIban(e.target.value)}
                      placeholder="BE12 3456 7890 1234"
                    />
                    <Input
                      label="Routing / BIC"
                      value={wiseRouting}
                      onChange={(e) => setWiseRouting(e.target.value)}
                      placeholder="TRWIBEB1XXX"
                    />
                  </div>
                </div>
              )}

              {primaryMethod === 'BANK_TRANSFER' && (
                <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-3">
                  <p className="text-xs font-semibold text-foreground">Bank Account Instructions</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Bank Name"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="HDFC Bank / Chase"
                    />
                    <Input
                      label="Account Holder"
                      value={accountHolder}
                      onChange={(e) => setAccountHolder(e.target.value)}
                      placeholder={businessName || 'Account Name'}
                    />
                    <Input
                      label="Account Number / IBAN"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder="•••• 1234"
                    />
                    <Input
                      label="IFSC / SWIFT / Routing"
                      value={ifscSwift}
                      onChange={(e) => setIfscSwift(e.target.value)}
                      placeholder="HDFC0000123"
                    />
                  </div>
                </div>
              )}

              {primaryMethod !== 'CASH' && (
                <div className="flex items-center gap-2.5 px-1">
                  <Checkbox
                    id="wizard-cash"
                    checked={cashEnabled}
                    onCheckedChange={(v) => setCashEnabled(Boolean(v))}
                  />
                  <label htmlFor="wizard-cash" className="text-xs text-muted-foreground cursor-pointer">
                    Also keep Cash / manual offline settlement available on invoices
                  </label>
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              {savedDone ? (
                <div className="space-y-4 py-2 text-center">
                  <div className="w-11 h-11 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <Check size={20} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">Workspace Ready</h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Saved default currency ({currency}), business profile, and{' '}
                      <strong>{selectedMethodInfo?.label || primaryMethod}</strong> as your payment mode.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
                    {primaryMethod === 'ONLINE' ? (
                      <>
                        <Button type="button" onClick={() => dismiss('/settings?tab=payments')}>
                          Connect Stripe Now <ArrowRight size={14} />
                        </Button>
                        <Button type="button" variant="outline" onClick={() => dismiss('/invoices/new')}>
                          Create First Invoice
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button type="button" onClick={() => dismiss('/invoices/new')}>
                          Create First Invoice <ArrowRight size={14} />
                        </Button>
                        <Button type="button" variant="outline" onClick={() => dismiss('/settings?tab=payments')}>
                          Review Payment Settings
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Review your workspace defaults below. You can update any setting later in Settings.
                  </p>
                  <div className="rounded-lg border border-border bg-muted/20 divide-y divide-border text-sm">
                    <div className="px-4 py-2.5 flex justify-between gap-2">
                      <span className="text-muted-foreground">Region &amp; Currency</span>
                      <span className="font-medium text-foreground">
                        {activeRegion ? `${activeRegion.name} · ` : ''}
                        {currency}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between gap-2">
                      <span className="text-muted-foreground">Default Tax</span>
                      <span className="font-medium text-foreground">
                        {applyRegionalTax && taxType !== 'NONE' ? `${taxType} (${taxRate}%)` : 'No default tax'}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between gap-2">
                      <span className="text-muted-foreground">Business Name</span>
                      <span className="font-medium text-foreground">{businessName || 'Not set'}</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between gap-2">
                      <span className="text-muted-foreground">Invoice Numbering</span>
                      <span className="font-medium text-foreground">{invoicePrefix || 'INV'}-0001</span>
                    </div>
                    <div className="px-4 py-2.5 flex justify-between gap-2">
                      <span className="text-muted-foreground">Primary Payment Mode</span>
                      <span className="font-medium text-foreground text-right">
                        {selectedMethodInfo?.label || primaryMethod}
                        {alsoEnableUpi && primaryMethod !== 'UPI' ? ' + UPI QR' : ''}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {!savedDone && (
          <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-border bg-muted/10">
            <button
              type="button"
              onClick={() => dismiss()}
              disabled={saving}
              className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Skip for now
            </button>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  onClick={() => {
                    setError('');
                    setStep((s) => Math.max(0, s - 1));
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </Button>
              )}

              {!isLast ? (
                <Button type="button" size="sm" onClick={handleNext}>
                  Next <ArrowRight size={14} />
                </Button>
              ) : (
                <Button type="button" size="sm" onClick={handleSaveSetup} disabled={saving}>
                  {saving ? (
                    <span className="flex items-center gap-2">
                      <Spinner size={14} /> Saving…
                    </span>
                  ) : (
                    <>
                      Save &amp; Finish Setup <Check size={14} />
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
