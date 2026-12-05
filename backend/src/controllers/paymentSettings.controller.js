const {
  getPaymentSettings,
  updatePaymentSettings,
  beginStripeConnect,
  refreshStripeStatus,
  disconnectStripe,
  connectRazorpay,
  disconnectRazorpay,
  connectPayPal,
  disconnectPayPal,
  connectWise,
  disconnectWise,
} = require("../services/paymentSettings.service");

const CONNECT_ERRORS = {
  INVALID_PAYMENT_URL: { status: 422, code: "VALIDATION_ERROR", message: "Payment links must start with http:// or https://." },
  INVALID_PORTAL_GATEWAY: { status: 422, code: "VALIDATION_ERROR", message: "Invalid default online gateway selected." },
  RAZORPAY_CREDENTIALS_REQUIRED: { status: 422, code: "VALIDATION_ERROR", message: "Razorpay Key ID and Key Secret are required." },
  RAZORPAY_INVALID_CREDENTIALS: { status: 400, code: "INVALID_CREDENTIALS", message: "Invalid Razorpay Key ID or Key Secret." },
  RAZORPAY_UNREACHABLE: { status: 502, code: "PROVIDER_UNREACHABLE", message: "Could not reach Razorpay to verify credentials. Please try again." },
  PAYPAL_CREDENTIALS_REQUIRED: { status: 422, code: "VALIDATION_ERROR", message: "PayPal Client ID and Client Secret are required." },
  PAYPAL_INVALID_CREDENTIALS: { status: 400, code: "INVALID_CREDENTIALS", message: "Invalid PayPal Client ID or Client Secret for the selected mode." },
  PAYPAL_UNREACHABLE: { status: 502, code: "PROVIDER_UNREACHABLE", message: "Could not reach PayPal to verify credentials. Please try again." },
  WISE_CREDENTIALS_REQUIRED: { status: 422, code: "VALIDATION_ERROR", message: "Wise API Token is required." },
  WISE_INVALID_CREDENTIALS: { status: 400, code: "INVALID_CREDENTIALS", message: "Invalid Wise API Token." },
  WISE_NO_PROFILES: { status: 400, code: "INVALID_CREDENTIALS", message: "No active Wise profile found for that token." },
  WISE_UNREACHABLE: { status: 502, code: "PROVIDER_UNREACHABLE", message: "Could not reach Wise to verify credentials." },
  STRIPE_NOT_CONFIGURED: {
    status: 503,
    code: "STRIPE_NOT_CONFIGURED",
    message: "Stripe is not enabled on this server yet. Please connect PayPal, Wise, or Razorpay, or use UPI payments instead.",
  },
};

function handleConnectError(res, err, fallbackMessage) {
  const mapped = CONNECT_ERRORS[err.message];
  if (mapped) {
    return res.status(mapped.status).json({
      success: false,
      error: { code: mapped.code, message: mapped.message },
    });
  }
  console.error(err);
  return res.status(500).json({
    success: false,
    error: { code: "SERVER_ERROR", message: fallbackMessage },
  });
}

async function get(req, res) {
  try {
    const settings = await getPaymentSettings(req.user.id);
    return res.json({ success: true, data: settings });
  } catch (err) {
    return handleConnectError(res, err, "Could not load payment settings.");
  }
}

async function update(req, res) {
  try {
    const settings = await updatePaymentSettings(req.user.id, req.body);
    return res.json({ success: true, data: settings });
  } catch (err) {
    return handleConnectError(res, err, "Could not update payment settings.");
  }
}

async function stripeConnect(req, res) {
  try {
    const result = await beginStripeConnect(req.user.id);
    return res.json({ success: true, data: result });
  } catch (err) {
    if (err.message === "STRIPE_NOT_CONFIGURED") {
      return handleConnectError(res, err, "Stripe is not enabled.");
    }
    if (err.message === "STRIPE_CONNECT_UNAVAILABLE") {
      return res.status(400).json({
        success: false,
        error: {
          code: "STRIPE_CONNECT_UNAVAILABLE",
          message:
            "Stripe Connect is not available. Enable Connect in your Stripe dashboard, then try again.",
        },
      });
    }
    console.error(err);
    return res.status(500).json({
      success: false,
      error: { code: "STRIPE_ERROR", message: "Could not start Stripe onboarding." },
    });
  }
}

async function stripeStatus(req, res) {
  try {
    const status = await refreshStripeStatus(req.user.id);
    return res.json({ success: true, data: status });
  } catch (err) {
    return handleConnectError(res, err, "Could not load Stripe status.");
  }
}

async function stripeDisconnect(req, res) {
  try {
    const settings = await disconnectStripe(req.user.id);
    return res.json({ success: true, data: settings });
  } catch (err) {
    return handleConnectError(res, err, "Could not disconnect Stripe.");
  }
}

async function razorpayConnect(req, res) {
  try {
    const settings = await connectRazorpay(req.user.id, req.body);
    return res.json({ success: true, data: settings });
  } catch (err) {
    return handleConnectError(res, err, "Could not connect Razorpay account.");
  }
}

async function razorpayDisconnect(req, res) {
  try {
    const settings = await disconnectRazorpay(req.user.id);
    return res.json({ success: true, data: settings });
  } catch (err) {
    return handleConnectError(res, err, "Could not disconnect Razorpay.");
  }
}

async function paypalConnect(req, res) {
  try {
    const settings = await connectPayPal(req.user.id, req.body);
    return res.json({ success: true, data: settings });
  } catch (err) {
    return handleConnectError(res, err, "Could not connect PayPal account.");
  }
}

async function paypalDisconnect(req, res) {
  try {
    const settings = await disconnectPayPal(req.user.id);
    return res.json({ success: true, data: settings });
  } catch (err) {
    return handleConnectError(res, err, "Could not disconnect PayPal.");
  }
}

async function wiseConnect(req, res) {
  try {
    const settings = await connectWise(req.user.id, req.body);
    return res.json({ success: true, data: settings });
  } catch (err) {
    return handleConnectError(res, err, "Could not connect Wise account.");
  }
}

async function wiseDisconnect(req, res) {
  try {
    const settings = await disconnectWise(req.user.id);
    return res.json({ success: true, data: settings });
  } catch (err) {
    return handleConnectError(res, err, "Could not disconnect Wise.");
  }
}

module.exports = {
  get,
  update,
  stripeConnect,
  stripeStatus,
  stripeDisconnect,
  razorpayConnect,
  razorpayDisconnect,
  paypalConnect,
  paypalDisconnect,
  wiseConnect,
  wiseDisconnect,
};
