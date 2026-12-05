// Default to the same-origin '/api' proxy (see next.config.mjs rewrites) so
// auth cookies stay first-party. This is what makes login work on iOS
// Safari/Chrome and any browser that blocks third-party cookies.
// Set NEXT_PUBLIC_API_URL only if you intentionally want to call the backend
// origin directly (not recommended for cookie auth).
const BASE_URL = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '');

// Deduplicate concurrent 401 refresh calls so parallel requests on startup or
// page load trigger only a single POST /auth/refresh round-trip.
let refreshPromise = null;

async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function request(path, options = {}, token = null, _retried = false) {
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  // Access token expired? Try a silent cookie refresh once, then replay.
  if (
    res.status === 401 &&
    !_retried &&
    !path.startsWith('/auth/') &&
    !path.startsWith('/ops/')
  ) {
    const refreshed = await refreshSession();
    if (refreshed) return request(path, options, token, true);
  }

  const data = await res.json();

  if (!res.ok) {
    const error = new Error(data?.error?.message || 'Request failed');
    error.code = data?.error?.code;
    error.status = res.status;
    throw error;
  }

  return data;
}

function blobRequest(path, token, options = {}) {
  return fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    credentials: 'include',
  }).then(async (res) => {
    if (!res.ok) {
      let message = 'Request failed';
      try {
        const data = await res.json();
        message = data?.error?.message || message;
      } catch {
        // not JSON
      }
      const error = new Error(message);
      error.status = res.status;
      throw error;
    }
    const disp = res.headers.get('content-disposition') || '';
    const match = /filename="?([^";]+)"?/i.exec(disp);
    const blob = await res.blob();
    if (options.withMeta) {
      return { blob, filename: match ? match[1] : null };
    }
    return blob;
  });
}

// ── Auth ──────────────────────────────────────────
export const authApi = {
  register: (email, password, firstName, lastName, acceptedTerms = true) =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, firstName, lastName, acceptedTerms }),
    }),

  login: (email, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  refresh: () => request('/auth/refresh', { method: 'POST' }),

  logout: () => request('/auth/logout', { method: 'POST' }),

  me: () => request('/auth/me'),

  twoFactorLogin: (mfaToken, code) =>
    request('/auth/2fa/login', { method: 'POST', body: JSON.stringify({ mfaToken, code }) }),

  google: (credential) =>
    request('/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }),

  twoFactorSetup: () => request('/auth/2fa/setup', { method: 'POST' }),
  twoFactorEnable: (code) =>
    request('/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) }),
  twoFactorDisable: (code) =>
    request('/auth/2fa/disable', { method: 'POST', body: JSON.stringify({ code }) }),

  changePassword: (token, currentPassword, newPassword) =>
    request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }, token),

  forgotPassword: (email) =>
    request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),

  resetPassword: (token, newPassword) =>
    request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) }),

  deleteAccount: (token, password) =>
    request('/auth/account', { method: 'DELETE', body: JSON.stringify({ password }) }, token),
};

// ── User ──────────────────────────────────────────
export const userApi = {
  me: (token) => request('/users/me', {}, token),
  update: (token, body) =>
    request('/users/me', { method: 'PUT', body: JSON.stringify(body) }, token),
};

// ── Business profile ──────────────────────────────
export const businessApi = {
  get: (token) => request('/business', {}, token),
  update: (token, body) =>
    request('/business', { method: 'PUT', body: JSON.stringify(body) }, token),
};

// ── Payment settings ──────────────────────────────
export const paymentSettingsApi = {
  get: (token) => request('/payment-settings', {}, token),
  update: (token, body) =>
    request('/payment-settings', { method: 'PUT', body: JSON.stringify(body) }, token),
  stripeConnect: (token) =>
    request('/payment-settings/stripe/connect', { method: 'POST' }, token),
  stripeStatus: (token) => request('/payment-settings/stripe/status', {}, token),
  stripeDisconnect: (token) =>
    request('/payment-settings/stripe/disconnect', { method: 'POST' }, token),
  razorpayConnect: (token, body) =>
    request('/payment-settings/razorpay/connect', { method: 'POST', body: JSON.stringify(body) }, token),
  razorpayDisconnect: (token) =>
    request('/payment-settings/razorpay/disconnect', { method: 'POST' }, token),
  paypalConnect: (token, body) =>
    request('/payment-settings/paypal/connect', { method: 'POST', body: JSON.stringify(body) }, token),
  paypalDisconnect: (token) =>
    request('/payment-settings/paypal/disconnect', { method: 'POST' }, token),
  wiseConnect: (token, body) =>
    request('/payment-settings/wise/connect', { method: 'POST', body: JSON.stringify(body) }, token),
  wiseDisconnect: (token) =>
    request('/payment-settings/wise/disconnect', { method: 'POST' }, token),
};

// ── Clients ───────────────────────────────────────
export const clientApi = {
  list: (token, params = {}, options = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/clients${query ? '?' + query : ''}`, options, token);
  },
  get: (token, id) => request(`/clients/${id}`, {}, token),
  create: (token, body) =>
    request('/clients', { method: 'POST', body: JSON.stringify(body) }, token),
  update: (token, id, body) =>
    request(`/clients/${id}`, { method: 'PUT', body: JSON.stringify(body) }, token),
  remove: (token, id) =>
    request(`/clients/${id}`, { method: 'DELETE' }, token),
};

// ── Products (reusable catalog) ────────────────────
export const productApi = {
  list: (token, params = {}, options = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/products${query ? '?' + query : ''}`, options, token);
  },
  get: (token, id) => request(`/products/${id}`, {}, token),
  create: (token, body) =>
    request('/products', { method: 'POST', body: JSON.stringify(body) }, token),
  update: (token, id, body) =>
    request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(body) }, token),
  remove: (token, id) => request(`/products/${id}`, { method: 'DELETE' }, token),
};

// ── Dashboard ─────────────────────────────────────
export const dashboardApi = {
  get: (token) => request('/dashboard', {}, token),
};

// ── Guest ─────────────────────────────────────────
export const guestApi = {
  // Returns a PDF Blob (the endpoint streams a PDF, not JSON).
  createInvoice: async (body) => {
    const res = await fetch(`${BASE_URL}/guest/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      let message = 'Could not generate invoice';
      try {
        const data = await res.json();
        message = data?.error?.message || message;
      } catch {
        // not JSON
      }
      const error = new Error(message);
      error.status = res.status;
      throw error;
    }

    return res.blob();
  },
};

// ── Invoices ──────────────────────────────────────
export const invoiceApi = {
  list: (token, params = {}, options = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/invoices${query ? '?' + query : ''}`, options, token);
  },

  summary: (token) => request('/invoices/summary', {}, token),

  get: (token, invoiceId) => request(`/invoices/${invoiceId}`, {}, token),

  create: (token, body) =>
    request('/invoices', { method: 'POST', body: JSON.stringify(body) }, token),

  update: (token, invoiceId, body) =>
    request(`/invoices/${invoiceId}`, { method: 'PUT', body: JSON.stringify(body) }, token),

  remove: (token, invoiceId) =>
    request(`/invoices/${invoiceId}`, { method: 'DELETE' }, token),

  duplicate: (token, invoiceId) =>
    request(`/invoices/${invoiceId}/duplicate`, { method: 'POST' }, token),

  cancel: (token, invoiceId) =>
    request(`/invoices/${invoiceId}/cancel`, { method: 'POST' }, token),

  archive: (token, invoiceId) =>
    request(`/invoices/${invoiceId}/archive`, { method: 'POST' }, token),

  unarchive: (token, invoiceId) =>
    request(`/invoices/${invoiceId}/unarchive`, { method: 'POST' }, token),

  send: (token, invoiceId) =>
    request(`/invoices/${invoiceId}/send`, { method: 'POST' }, token),

  resend: (token, invoiceId, body = {}) =>
    request(`/invoices/${invoiceId}/resend`, { method: 'POST', body: JSON.stringify(body) }, token),

  remind: (token, invoiceId) =>
    request(`/invoices/${invoiceId}/remind`, { method: 'POST' }, token),

  markPaid: (token, invoiceId) =>
    request(`/invoices/${invoiceId}/mark-paid`, { method: 'POST' }, token),

  pdf: (token, invoiceId) => blobRequest(`/invoices/${invoiceId}/pdf`, token),

  pdfUrl: (invoiceId) => `${BASE_URL}/invoices/${invoiceId}/pdf`,
};

// ── Payments ──────────────────────────────────────
export const paymentApi = {
  history: (token, params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/payments${query ? '?' + query : ''}`, {}, token);
  },

  // PaymentIntent flow (Stripe Elements) — returns a client secret.
  pay: (token, invoiceId, idempotencyKey) =>
    request(`/payments/${invoiceId}/pay`, {
      method: 'POST',
      ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
    }, token),

  // Hosted Stripe Checkout — returns { url } to redirect the browser to.
  checkout: (token, invoiceId, idempotencyKey) =>
    request('/payments/stripe/checkout', {
      method: 'POST',
      ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
      body: JSON.stringify({ invoiceId }),
    }, token),

  // Hosted Razorpay Payment Link — returns { url, id }.
  razorpayCheckout: (token, invoiceId) =>
    request('/payments/razorpay/checkout', {
      method: 'POST',
      body: JSON.stringify({ invoiceId }),
    }, token),

  // Hosted PayPal Order — returns { url, orderId }.
  paypalCheckout: (token, invoiceId) =>
    request('/payments/paypal/checkout', {
      method: 'POST',
      body: JSON.stringify({ invoiceId }),
    }, token),
};

// ── Recurring Invoices ────────────────────────────
export const recurringApi = {
  list: (token) => request('/recurring', {}, token),
  create: (token, body) =>
    request('/recurring', { method: 'POST', body: JSON.stringify(body) }, token),
  update: (token, id, body) =>
    request(`/recurring/${id}`, { method: 'PUT', body: JSON.stringify(body) }, token),
  remove: (token, id) =>
    request(`/recurring/${id}`, { method: 'DELETE' }, token),
  runDue: (token) =>
    request('/recurring/run', { method: 'POST' }, token),
};

// ── Analytics & Reports ───────────────────────────
export const analyticsApi = {
  overview: (token, params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/analytics${query ? '?' + query : ''}`, {}, token);
  },
  exportReport: (token, params = {}) => {
    const query = new URLSearchParams(params).toString();
    return blobRequest(`/analytics/export${query ? '?' + query : ''}`, token, { withMeta: true });
  },
};

// ── Isolated Server-Side Ops Admin (/ops) ─────────
export const opsApi = {
  login: (username, password) =>
    request('/ops/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  logout: () => request('/ops/auth/logout', { method: 'POST' }),
  me: () => request('/ops/auth/me'),
  monitoring: () => request('/ops/monitoring'),
  users: (params = {}, options = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/ops/users${query ? '?' + query : ''}`, options);
  },
  auditLogs: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/ops/audit-logs${query ? '?' + query : ''}`);
  },
};
