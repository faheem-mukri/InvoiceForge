/**
 * Shared country/region presets, currency catalog, and regional payment defaults.
 *
 * When a user picks their operating region (either during onboarding or in
 * Settings -> Invoice Defaults), InvoiceForge derives:
 *  - default_currency (stored on business_profiles)
 *  - suggested default_tax_type & rate (GST, VAT, Sales Tax)
 *  - locally preferred payment methods (e.g. UPI QR + Razorpay in India;
 *    Stripe + PayPal in the US, UK, EU, Canada, Australia, and Singapore).
 */

export const SUPPORTED_CURRENCIES = [
  'USD',
  'INR',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'AED',
  'SGD',
  'JPY',
];

export const CURRENCY_LABELS = {
  USD: 'USD ($) — US Dollar',
  INR: 'INR (₹) — Indian Rupee',
  EUR: 'EUR (€) — Euro',
  GBP: 'GBP (£) — British Pound',
  CAD: 'CAD ($) — Canadian Dollar',
  AUD: 'AUD ($) — Australian Dollar',
  AED: 'AED — UAE Dirham',
  SGD: 'SGD ($) — Singapore Dollar',
  JPY: 'JPY (¥) — Japanese Yen',
};

export const REGIONS = [
  {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    taxType: 'GST',
    taxRate: 18,
    taxIdLabel: 'GSTIN',
    taxIdPlaceholder: '22AAAAA0000A1Z5',
    upiRecommended: true,
    defaultPrimaryMethod: 'UPI',
    recommendedMethods: ['UPI', 'RAZORPAY', 'BANK_TRANSFER'],
  },
  {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    taxType: 'SALES',
    taxRate: 0,
    taxIdLabel: 'EIN / Tax ID',
    taxIdPlaceholder: '12-3456789',
    upiRecommended: false,
    defaultPrimaryMethod: 'ONLINE',
    recommendedMethods: ['ONLINE', 'PAYPAL', 'BANK_TRANSFER'],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    currency: 'GBP',
    taxType: 'VAT',
    taxRate: 20,
    taxIdLabel: 'VAT Number',
    taxIdPlaceholder: 'GB123456789',
    upiRecommended: false,
    defaultPrimaryMethod: 'ONLINE',
    recommendedMethods: ['ONLINE', 'PAYPAL', 'WISE'],
  },
  {
    code: 'EU',
    name: 'European Union (Eurozone)',
    currency: 'EUR',
    taxType: 'VAT',
    taxRate: 20,
    taxIdLabel: 'VAT ID',
    taxIdPlaceholder: 'DE123456789',
    upiRecommended: false,
    defaultPrimaryMethod: 'ONLINE',
    recommendedMethods: ['ONLINE', 'WISE', 'PAYPAL'],
  },
  {
    code: 'CA',
    name: 'Canada',
    currency: 'CAD',
    taxType: 'GST',
    taxRate: 5,
    taxIdLabel: 'BN / GST Number',
    taxIdPlaceholder: '123456789RT0001',
    upiRecommended: false,
    defaultPrimaryMethod: 'ONLINE',
    recommendedMethods: ['ONLINE', 'PAYPAL', 'BANK_TRANSFER'],
  },
  {
    code: 'AU',
    name: 'Australia',
    currency: 'AUD',
    taxType: 'GST',
    taxRate: 10,
    taxIdLabel: 'ABN',
    taxIdPlaceholder: '12 345 678 901',
    upiRecommended: false,
    defaultPrimaryMethod: 'ONLINE',
    recommendedMethods: ['ONLINE', 'PAYPAL', 'BANK_TRANSFER'],
  },
  {
    code: 'AE',
    name: 'United Arab Emirates',
    currency: 'AED',
    taxType: 'VAT',
    taxRate: 5,
    taxIdLabel: 'TRN',
    taxIdPlaceholder: '100000000000003',
    upiRecommended: false,
    defaultPrimaryMethod: 'ONLINE',
    recommendedMethods: ['ONLINE', 'WISE', 'BANK_TRANSFER'],
  },
  {
    code: 'SG',
    name: 'Singapore',
    currency: 'SGD',
    taxType: 'GST',
    taxRate: 9,
    taxIdLabel: 'UEN / GST Reg No.',
    taxIdPlaceholder: '202012345A',
    upiRecommended: false,
    defaultPrimaryMethod: 'ONLINE',
    recommendedMethods: ['ONLINE', 'PAYPAL', 'WISE'],
  },
  {
    code: 'JP',
    name: 'Japan',
    currency: 'JPY',
    taxType: 'CUSTOM',
    taxRate: 10,
    taxIdLabel: 'Corporate / Invoice Reg No.',
    taxIdPlaceholder: 'T1234567890123',
    upiRecommended: false,
    defaultPrimaryMethod: 'ONLINE',
    recommendedMethods: ['ONLINE', 'PAYPAL', 'BANK_TRANSFER'],
  },
];

export const PAYMENT_METHOD_CATALOG = [
  {
    id: 'UPI',
    label: 'UPI QR Code',
    shortDesc: 'Instant scan & pay via any Indian UPI app on generated PDFs',
    isOnlineGateway: false,
  },
  {
    id: 'RAZORPAY',
    label: 'Razorpay',
    shortDesc: 'Accept UPI, RuPay, domestic cards & netbanking via Razorpay',
    isOnlineGateway: true,
  },
  {
    id: 'ONLINE',
    label: 'Stripe',
    shortDesc: 'Accept global credit/debit cards, Apple Pay & Google Pay',
    isOnlineGateway: true,
  },
  {
    id: 'PAYPAL',
    label: 'PayPal Business',
    shortDesc: 'Receive payments via PayPal Business email or PayPal.me link',
    isOnlineGateway: true,
  },
  {
    id: 'WISE',
    label: 'Wise',
    shortDesc: 'Receive low-fee international bank transfers (IBAN / Routing)',
    isOnlineGateway: false,
  },
  {
    id: 'BANK_TRANSFER',
    label: 'Bank Transfer',
    shortDesc: 'Display ACH / NEFT / Wire bank details on your invoices',
    isOnlineGateway: false,
  },
  {
    id: 'CASH',
    label: 'Cash / Cheque',
    shortDesc: 'Track manual offline settlements on your ledger',
    isOnlineGateway: false,
  },
];

const EU_LOCALES = new Set([
  'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'IE', 'PT', 'FI', 'GR', 'LU',
]);

export function getRegionByCode(code) {
  return REGIONS.find((r) => r.code === code) || null;
}

export function inferRegionCodeFromCurrency(currency) {
  const match = REGIONS.find((r) => r.currency === currency);
  return match ? match.code : 'OTHER';
}

export function guessUserRegionCode() {
  if (typeof window === 'undefined') return 'US';
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Kolkata') || tz.includes('Calcutta') || tz.startsWith('Asia/India')) return 'IN';
    if (tz === 'Europe/London') return 'GB';
    if (tz === 'Asia/Dubai') return 'AE';
    if (tz === 'Asia/Singapore') return 'SG';
    if (tz === 'Asia/Tokyo') return 'JP';
    if (tz.startsWith('Australia/')) return 'AU';
    if (tz.startsWith('Europe/')) return 'EU';

    const lang = (navigator.language || '').toUpperCase();
    const countryPart = lang.includes('-') ? lang.split('-')[1] : '';
    if (countryPart === 'IN') return 'IN';
    if (countryPart === 'GB' || countryPart === 'UK') return 'GB';
    if (countryPart === 'CA') return 'CA';
    if (countryPart === 'AU') return 'AU';
    if (countryPart === 'AE') return 'AE';
    if (countryPart === 'SG') return 'SG';
    if (countryPart === 'JP') return 'JP';
    if (EU_LOCALES.has(countryPart)) return 'EU';
  } catch {
    // Fallback cleanly in restricted environments
  }
  return 'US';
}
