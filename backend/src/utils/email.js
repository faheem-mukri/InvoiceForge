/**
 * Email delivery.
 *
 * IMPORTANT: cloud hosts (Render free tier, Railway non-Pro, etc.) block
 * outbound SMTP ports (25/465/587), so SMTP times out in production. Prefer an
 * HTTP-API provider (port 443), which is never blocked.
 *
 * Provider is auto-selected by which env var is present, in priority order:
 *   1. BREVO_API_KEY   → Brevo HTTP API (free, single-sender verification, no
 *                        domain needed, sends to any recipient)
 *   2. RESEND_API_KEY  → Resend HTTP API (needs a verified domain to email
 *                        anyone other than your own account address)
 *   3. SMTP_HOST       → SMTP via nodemailer (local dev / hosts that allow SMTP)
 *   4. none            → log to console (dev fallback)
 */
const nodemailer = require("nodemailer");

const FROM = process.env.EMAIL_FROM || "InvoiceForge <no-reply@invoiceforge.local>";

// Parse "Display Name <email@host>" (or a bare address) into parts.
function parseFrom(value) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value || "");
  if (m) return { name: m[1] || "InvoiceForge", email: m[2].trim() };
  return { name: "InvoiceForge", email: (value || "").trim() };
}

let transporter = null;
const smtpConfigured = Boolean(process.env.SMTP_HOST);
if (smtpConfigured) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || "587", 10),
    secure: process.env.SMTP_SECURE === "true",
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    // Fail fast instead of hanging the request when the port is blocked.
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

const provider = process.env.BREVO_API_KEY
  ? "brevo"
  : process.env.RESEND_API_KEY
  ? "resend"
  : smtpConfigured
  ? "smtp"
  : "console";

// attachments (caller format): [{ filename, content: Buffer, contentType }]
async function sendViaBrevo({ to, subject, text, html, attachments, replyTo, fromName }) {
  const sender = parseFrom(FROM);
  const body = {
    // The email address must stay our verified sender; only the display name
    // varies per business.
    sender: { email: sender.email, name: fromName || sender.name },
    to: [{ email: to }],
    ...(replyTo ? { replyTo: { email: replyTo } } : {}),
    subject,
    ...(html ? { htmlContent: html } : {}),
    ...(text ? { textContent: text } : {}),
    ...(attachments?.length
      ? { attachment: attachments.map((a) => ({ name: a.filename, content: a.content.toString("base64") })) }
      : {}),
  };
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Brevo send failed (${res.status}): ${detail.slice(0, 300)}`);
  }
  return { sent: true };
}

async function sendViaResend({ to, subject, text, html, attachments, replyTo, fromName }) {
  const sender = parseFrom(FROM);
  const body = {
    from: fromName ? `${fromName.replace(/[<>"]/g, "")} <${sender.email}>` : FROM,
    to: [to],
    ...(replyTo ? { reply_to: [replyTo] } : {}),
    subject,
    ...(html ? { html } : {}),
    ...(text ? { text } : {}),
    ...(attachments?.length
      ? { attachments: attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })) }
      : {}),
  };
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Resend send failed (${res.status}): ${detail.slice(0, 300)}`);
  }
  return { sent: true };
}

/**
 * @param replyTo   Address replies should go to (the user's business email).
 *                  We can't put the user's address in From — that needs SPF/DKIM
 *                  on their domain — so mail is sent from our authenticated
 *                  sender and replies are routed back to them.
 * @param fromName  Optional display name, e.g. "Priya's Bakery (via InvoiceForge)",
 *                  so the recipient recognises the business, not our app.
 */
async function sendMail({ to, subject, text, html, attachments, replyTo, fromName }) {
  if (!to) {
    console.warn("Email skipped: no recipient address.");
    return { sent: false, reason: "NO_RECIPIENT" };
  }

  const opts = { to, subject, text, html, attachments, replyTo, fromName };

  if (provider === "brevo") return sendViaBrevo(opts);
  if (provider === "resend") return sendViaResend(opts);

  if (provider === "smtp") {
    const sender = parseFrom(FROM);
    await transporter.sendMail({
      from: fromName ? `"${fromName.replace(/"/g, "")}" <${sender.email}>` : FROM,
      to,
      subject,
      text,
      html,
      attachments,
      ...(replyTo ? { replyTo } : {}),
    });
    return { sent: true };
  }

  // console fallback (no provider configured)
  console.log("──────── EMAIL (dev fallback, no provider configured) ────────");
  console.log("To:", to);
  console.log("Subject:", subject);
  console.log(text || html);
  if (attachments?.length) console.log(`Attachments: ${attachments.map((a) => a.filename).join(", ")}`);
  console.log("───────────────────────────────────────────────────────────");
  return { sent: false, reason: "EMAIL_NOT_CONFIGURED" };
}

// Builds the "sent on behalf of" identity for a business.
//
// We cannot put the user's own address in From: that requires SPF/DKIM records
// on their domain, and forging it gets the mail spam-filtered and harms our
// sending reputation for every other user. So the industry-standard approach is
// used instead — send from our authenticated address, show the business as the
// display name, and route replies back to the business.
function senderIdentity(business) {
  const name = business?.business_name?.trim();
  const email = business?.business_email?.trim();
  return {
    ...(name ? { fromName: `${name} (via InvoiceForge)` } : {}),
    ...(email ? { replyTo: email } : {}),
  };
}

function money(amountInCents, currency) {
  const symbols = { USD: "$", EUR: "€", GBP: "£", INR: "₹" };
  const sym = symbols[currency] || `${currency} `;
  return `${sym}${((amountInCents || 0) / 100).toFixed(2)}`;
}

function pdfAttachment(invoice, pdfBuffer) {
  if (!pdfBuffer) return [];
  return [
    {
      filename: `invoice_${invoice.invoice_number}.pdf`,
      content: pdfBuffer,
      contentType: "application/pdf",
    },
  ];
}

function paymentDetailsText(invoice) {
  const d = invoice.payment_details || {};
  const m = invoice.payment_method;
  if (m === "BANK_TRANSFER") {
    const lines = [];
    if (d.bank_name) lines.push(`Bank: ${d.bank_name}`);
    if (d.account_holder_name) lines.push(`Account Holder: ${d.account_holder_name}`);
    if (d.account_number) lines.push(`Account Number: ${d.account_number}`);
    if (d.ifsc_swift_code) lines.push(`IFSC/SWIFT: ${d.ifsc_swift_code}`);
    if (d.branch_name) lines.push(`Branch: ${d.branch_name}`);
    if (d.account_type) lines.push(`Account Type: ${d.account_type}`);
    return lines.length ? { title: "Bank transfer details", lines } : null;
  }
  if (m === "UPI") {
    const lines = [];
    if (d.upi_id) lines.push(`UPI ID: ${d.upi_id}`);
    if (d.upi_merchant_name) lines.push(`Merchant: ${d.upi_merchant_name}`);
    return lines.length ? { title: "UPI details", lines } : null;
  }
  if (m === "PAYPAL") {
    const lines = [];
    if (d.paypal_email) lines.push(`PayPal Email: ${d.paypal_email}`);
    if (d.paypal_link) lines.push(`PayPal Link: ${d.paypal_link}`);
    return lines.length ? { title: "PayPal details", lines } : null;
  }
  if (m === "WISE") {
    const lines = [];
    if (d.wise_account_holder) lines.push(`Account Holder: ${d.wise_account_holder}`);
    if (d.wise_email) lines.push(`Wise Email: ${d.wise_email}`);
    if (d.wise_iban) lines.push(`IBAN / Account: ${d.wise_iban}`);
    if (d.wise_routing) lines.push(`Routing / BIC: ${d.wise_routing}`);
    return lines.length ? { title: "Wise transfer details", lines } : null;
  }
  if (m === "RAZORPAY") {
    return d.razorpay_payment_link
      ? { title: "Razorpay Payment Link", lines: [`Pay via Razorpay: ${d.razorpay_payment_link}`] }
      : null;
  }
  if (m === "CHEQUE") {
    return {
      title: "Cheque payment",
      lines: [d.cheque_payable_to ? `Payable to: ${d.cheque_payable_to}` : "Payable by cheque"],
    };
  }
  if (m === "PAYMENT_LINK") {
    return d.custom_link_url
      ? { title: d.custom_link_label || "Online Payment Link", lines: [`Pay here: ${d.custom_link_url}`] }
      : null;
  }
  if (m === "CASH" || m === "COD") {
    return { title: "Payment method", lines: ["Cash"] };
  }
  return null;
}

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildInvoiceEmailContent({
  invoice,
  business,
  subject,
  message,
}) {
  const businessName = business?.business_name || "Your supplier";
  const amount = money(invoice.total_amount, invoice.currency);
  const finalSubject = subject || `Invoice ${invoice.invoice_number} from ${businessName}`;
  const due = invoice.due_date ? new Date(invoice.due_date).toISOString().split("T")[0] : null;
  const isOnline = invoice.payment_method === "ONLINE";
  const details = isOnline ? null : paymentDetailsText(invoice);

  const intro = message
    ? message
    : `${businessName} has sent you invoice ${invoice.invoice_number} for ${amount}.${due ? ` Due by ${due}.` : ""}`;

  const detailsTextBlock = details
    ? `\n${details.title}:\n${details.lines.join("\n")}${
        invoice.payment_method === "UPI"
          ? "\n(A scannable UPI QR code is embedded on the attached PDF.)"
          : ""
      }\n`
    : "";

  const text = [
    `Hi ${invoice.client_name || "there"},`,
    "",
    intro,
    "",
    "Your invoice is attached as a PDF.",
    detailsTextBlock,
    "",
    "Thank you.",
  ]
    .filter(Boolean)
    .join("\n");

  const safeClient = escapeHtml(invoice.client_name || "there");
  const safeIntro = escapeHtml(intro);
  const safeDetailsHtml = details
    ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;margin:16px 0">
         <p style="margin:0 0 6px;font-weight:600">${escapeHtml(details.title)}</p>
         ${details.lines.map((l) => `<p style="margin:2px 0;color:#475569">${escapeHtml(l)}</p>`).join("")}
         ${
           invoice.payment_method === "UPI"
             ? `<p style="margin:6px 0 0;color:#64748b;font-size:12px">Scan the UPI QR code directly in the attached PDF.</p>`
             : ""
         }
       </div>`
    : "";

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#1f2937">
      <p>Hi ${safeClient},</p>
      <p>${safeIntro}</p>
      <p>Your invoice is attached as a PDF.</p>
      ${safeDetailsHtml}
      <p style="color:#6b7280;font-size:12px">Thank you for your business.</p>
    </div>`;

  return { subject: finalSubject, text, html };
}

async function sendInvoiceEmail(opts) {
  const { subject, text, html } = buildInvoiceEmailContent(opts);
  return sendMail({
    to: opts.invoice.client_email,
    subject,
    text,
    html,
    attachments: pdfAttachment(opts.invoice, opts.pdfBuffer),
    // Recipient sees the business as the sender and replies reach them
    // directly, even though delivery goes through our verified address.
    ...senderIdentity(opts.business),
  });
}

async function sendThankYouEmail({ invoice, business, pdfBuffer }) {
  const businessName = business?.business_name || "Your supplier";
  const amount = money(invoice.total_amount, invoice.currency);
  const paidDate = invoice.paid_at
    ? new Date(invoice.paid_at).toISOString().split("T")[0]
    : new Date().toISOString().split("T")[0];

  const subject = `Payment received — invoice ${invoice.invoice_number}`;
  const text = [
    `Hi ${invoice.client_name || "there"},`,
    "",
    `Thank you for your payment of ${amount}.`,
    `Invoice ${invoice.invoice_number} has been paid in full on ${paidDate}.`,
    "",
    `${businessName}`,
  ].join("\n");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#1f2937">
      <p>Hi ${escapeHtml(invoice.client_name || "there")},</p>
      <p>Thank you for your payment of <strong>${escapeHtml(amount)}</strong>.</p>
      <p>Invoice <strong>${escapeHtml(invoice.invoice_number)}</strong> has been paid in full on ${escapeHtml(paidDate)}.</p>
      <p style="color:#6b7280;font-size:12px">${escapeHtml(businessName)}</p>
    </div>`;

  return sendMail({
    to: invoice.client_email,
    subject,
    text,
    html,
    attachments: pdfAttachment(invoice, pdfBuffer),
    ...senderIdentity(business),
  });
}

module.exports = { sendMail, sendInvoiceEmail, sendThankYouEmail, buildInvoiceEmailContent, escapeHtml };
