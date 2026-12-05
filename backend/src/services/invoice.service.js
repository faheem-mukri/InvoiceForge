const pool = require('../db');
const { recordAudit } = require('../utils/audit');
const { computeTotals, computeItemTotal } = require('../utils/pricing');
const { nextInvoiceNumber } = require('./business.service');
const { sendInvoiceEmail } = require('../utils/email');
const {
  getPaymentSettings,
  buildPaymentSnapshot,
} = require('./paymentSettings.service');
const { generateInvoicePdfBuffer } = require('../pdf/invoicePdf');
const { sendPaymentNotifications } = require('../utils/paymentNotifications');
const {
  enqueueInvoiceEmail,
  enqueuePaymentNotifications,
} = require('../queues/emailQueue');

const INVOICE_COLUMNS = `
  id, user_id, client_id, type, status, invoice_number,
  client_name, client_email, client_phone, client_company,
  client_address, shipping_address, currency,
  discount_type, discount_value, tax_type, tax_rate,
  subtotal, discount_amount, tax_amount, shipping_amount,
  handling_amount, round_off, total_amount,
  payment_method, payment_terms, notes, terms,
  issue_date, due_date, paid_at, pdf_url,
  created_at, updated_at
`;

// Pull a client snapshot if a client_id is supplied but snapshot fields aren't.
async function resolveClientSnapshot(executor, userId, data) {
  const snapshot = {
    client_id: data.client_id || null,
    client_name: data.client_name,
    client_email: data.client_email || null,
    client_phone: data.client_phone || null,
    client_company: data.client_company || null,
    client_address: data.client_address || null,
    shipping_address: data.shipping_address || null,
  };

  if (data.client_id && !data.client_name) {
    const res = await executor.query(
      `SELECT * FROM clients WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
      [data.client_id, userId]
    );
    if (res.rows.length > 0) {
      const c = res.rows[0];
      snapshot.client_name = c.client_name;
      snapshot.client_email = snapshot.client_email || c.email;
      snapshot.client_phone = snapshot.client_phone || c.phone;
      snapshot.client_company = snapshot.client_company || c.company_name;
      snapshot.client_address = snapshot.client_address || c.billing_address;
      snapshot.shipping_address = snapshot.shipping_address || c.shipping_address;
    }
  }

  return snapshot;
}

function validateInvoiceInput(data) {
  if (!data.type || !['PRODUCT', 'SERVICE'].includes(data.type)) {
    throw new Error('INVALID_TYPE');
  }
  if (!data.client_name && !data.client_id) {
    throw new Error('CLIENT_REQUIRED');
  }
  if (!Array.isArray(data.items) || data.items.length === 0) {
    throw new Error('INVALID_ITEMS');
  }
  for (const item of data.items) {
    if (!item.description || item.quantity == null || item.unit_price == null) {
      throw new Error('INVALID_ITEM');
    }
    if (item.quantity <= 0) throw new Error('INVALID_QUANTITY');
    if (item.unit_price < 0) throw new Error('INVALID_PRICE');
  }
  if (data.issue_date && data.due_date) {
    if (new Date(data.due_date) < new Date(data.issue_date)) {
      throw new Error('INVALID_DUE_DATE');
    }
  }
  if (
    data.payment_method &&
    !['CASH', 'COD', 'BANK_TRANSFER', 'ONLINE', 'UPI', 'CARD', 'PAYPAL', 'WISE', 'RAZORPAY', 'CHEQUE', 'PAYMENT_LINK'].includes(data.payment_method)
  ) {
    throw new Error('INVALID_PAYMENT_METHOD');
  }
}

async function insertItems(executor, invoiceId, items) {
  if (!items || items.length === 0) return;
  const values = [];
  const placeholders = items.map((item, i) => {
    const totalPrice = computeItemTotal(item);
    const offset = i * 9;
    values.push(
      invoiceId,
      item.description,
      item.quantity,
      item.unit || null,
      item.unit_price,
      parseInt(item.discount, 10) || 0,
      parseInt(item.tax, 10) || 0,
      totalPrice,
      i + 1
    );
    return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8}, $${offset + 9})`;
  });

  await executor.query(
    `INSERT INTO invoice_items (
       invoice_id, description, quantity, unit, unit_price, discount, tax, total_price, position
     ) VALUES ${placeholders.join(', ')}`,
    values
  );
}

async function createInvoice(userId, data) {
  validateInvoiceInput(data);

  const isProduct = data.type === 'PRODUCT';
  const totals = computeTotals({
    items: data.items,
    discountType: data.discount_type,
    discountValue: data.discount_value,
    taxType: data.tax_type,
    taxRate: data.tax_rate,
    shippingAmount: isProduct ? data.shipping_amount : 0,
    handlingAmount: isProduct ? data.handling_amount : 0,
    roundOff: data.round_off,
  });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const snapshot = await resolveClientSnapshot(client, userId, data);

    // Snapshot the selected payment method's details from Payment Settings.
    const settings = await getPaymentSettings(userId);
    const paySnap = buildPaymentSnapshot(settings, data.payment_method);

    const invoiceNumber =
      data.invoice_number && String(data.invoice_number).trim()
        ? String(data.invoice_number).trim()
        : await nextInvoiceNumber(client, userId);

    const invoiceResult = await client.query(
      `INSERT INTO invoices (
         user_id, client_id, type, status, invoice_number,
         client_name, client_email, client_phone, client_company,
         client_address, shipping_address, currency,
         discount_type, discount_value, tax_type, tax_rate,
         subtotal, discount_amount, tax_amount, shipping_amount,
         handling_amount, round_off, total_amount,
         payment_method, payment_terms, notes, terms,
         issue_date, due_date, payment_provider, payment_details
       )
       VALUES (
         $1, $2, $3, 'DRAFT', $4,
         $5, $6, $7, $8,
         $9, $10, $11,
         $12, $13, $14, $15,
         $16, $17, $18, $19,
         $20, $21, $22,
         $23, $24, $25, $26,
         $27, $28, $29, $30
       )
       RETURNING id`,
      [
        userId,
        snapshot.client_id,
        data.type,
        invoiceNumber,
        snapshot.client_name,
        snapshot.client_email,
        snapshot.client_phone,
        snapshot.client_company,
        snapshot.client_address,
        snapshot.shipping_address,
        data.currency || 'USD',
        data.discount_type || 'NONE',
        data.discount_value || 0,
        data.tax_type || 'NONE',
        data.tax_rate || 0,
        totals.subtotal,
        totals.discountAmount,
        totals.taxAmount,
        totals.shippingAmount,
        totals.handlingAmount,
        totals.roundOff,
        totals.totalAmount,
        data.payment_method || null,
        data.payment_terms || null,
        data.notes || null,
        data.terms || null,
        data.issue_date || null,
        data.due_date || null,
        paySnap ? paySnap.provider : null,
        paySnap ? JSON.stringify(paySnap.details) : null,
      ]
    );

    const invoiceId = invoiceResult.rows[0].id;
    await insertItems(client, invoiceId, data.items);

    await recordAudit(client, {
      userId,
      entityType: 'INVOICE',
      entityId: invoiceId,
      action: 'INVOICE_CREATED',
      metadata: { invoice_number: invoiceNumber, total_amount: totals.totalAmount },
    });

    await client.query('COMMIT');
    return { invoiceId, invoiceNumber };
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') throw new Error('DUPLICATE_INVOICE_NUMBER');
    throw err;
  } finally {
    client.release();
  }
}

async function updateInvoice(userId, invoiceId, data) {
  validateInvoiceInput(data);

  const isProduct = data.type === 'PRODUCT';
  const totals = computeTotals({
    items: data.items,
    discountType: data.discount_type,
    discountValue: data.discount_value,
    taxType: data.tax_type,
    taxRate: data.tax_rate,
    shippingAmount: isProduct ? data.shipping_amount : 0,
    handlingAmount: isProduct ? data.handling_amount : 0,
    roundOff: data.round_off,
  });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      `SELECT status FROM invoices WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL FOR UPDATE`,
      [invoiceId, userId]
    );
    if (existing.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');
    if (existing.rows[0].status !== 'DRAFT') throw new Error('INVALID_STATE');

    const snapshot = await resolveClientSnapshot(client, userId, data);

    const settings = await getPaymentSettings(userId);
    const paySnap = buildPaymentSnapshot(settings, data.payment_method);

    await client.query(
      `UPDATE invoices SET
         client_id = $2, type = $3,
         client_name = $4, client_email = $5, client_phone = $6, client_company = $7,
         client_address = $8, shipping_address = $9, currency = $10,
         discount_type = $11, discount_value = $12, tax_type = $13, tax_rate = $14,
         subtotal = $15, discount_amount = $16, tax_amount = $17, shipping_amount = $18,
         handling_amount = $19, round_off = $20, total_amount = $21,
         payment_method = $22, payment_terms = $23, notes = $24, terms = $25,
         issue_date = $26, due_date = $27,
         payment_provider = $28, payment_details = $29, updated_at = now()
       WHERE id = $1`,
      [
        invoiceId,
        snapshot.client_id,
        data.type,
        snapshot.client_name,
        snapshot.client_email,
        snapshot.client_phone,
        snapshot.client_company,
        snapshot.client_address,
        snapshot.shipping_address,
        data.currency || 'USD',
        data.discount_type || 'NONE',
        data.discount_value || 0,
        data.tax_type || 'NONE',
        data.tax_rate || 0,
        totals.subtotal,
        totals.discountAmount,
        totals.taxAmount,
        totals.shippingAmount,
        totals.handlingAmount,
        totals.roundOff,
        totals.totalAmount,
        data.payment_method || null,
        data.payment_terms || null,
        data.notes || null,
        data.terms || null,
        data.issue_date || null,
        data.due_date || null,
        paySnap ? paySnap.provider : null,
        paySnap ? JSON.stringify(paySnap.details) : null,
      ]
    );

    await client.query(`DELETE FROM invoice_items WHERE invoice_id = $1`, [invoiceId]);
    await insertItems(client, invoiceId, data.items);

    await recordAudit(client, {
      userId,
      entityType: 'INVOICE',
      entityId: invoiceId,
      action: 'INVOICE_UPDATED',
    });

    await client.query('COMMIT');
    return { invoiceId };
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') throw new Error('DUPLICATE_INVOICE_NUMBER');
    throw err;
  } finally {
    client.release();
  }
}

async function duplicateInvoice(userId, invoiceId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const src = await client.query(
      `SELECT * FROM invoices WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
      [invoiceId, userId]
    );
    if (src.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');
    const inv = src.rows[0];

    const items = await client.query(
      `SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY position ASC NULLS LAST`,
      [invoiceId]
    );

    const invoiceNumber = await nextInvoiceNumber(client, userId);

    const newInvoice = await client.query(
      `INSERT INTO invoices (
         user_id, client_id, type, status, invoice_number,
         client_name, client_email, client_phone, client_company,
         client_address, shipping_address, currency,
         discount_type, discount_value, tax_type, tax_rate,
         subtotal, discount_amount, tax_amount, shipping_amount,
         handling_amount, round_off, total_amount,
         payment_method, payment_provider, payment_details, payment_terms, notes, terms
       )
       SELECT
         user_id, client_id, type, 'DRAFT', $2,
         client_name, client_email, client_phone, client_company,
         client_address, shipping_address, currency,
         discount_type, discount_value, tax_type, tax_rate,
         subtotal, discount_amount, tax_amount, shipping_amount,
         handling_amount, round_off, total_amount,
         payment_method, payment_provider, payment_details, payment_terms, notes, terms
       FROM invoices WHERE id = $1
       RETURNING id`,
      [invoiceId, invoiceNumber]
    );

    const newId = newInvoice.rows[0].id;

    if (items.rows.length > 0) {
      await client.query(
        `INSERT INTO invoice_items (
           invoice_id, description, quantity, unit, unit_price, discount, tax, total_price, position
         )
         SELECT $2, description, quantity, unit, unit_price, discount, tax, total_price, position
         FROM invoice_items
         WHERE invoice_id = $1
         ORDER BY position ASC NULLS LAST`,
        [invoiceId, newId]
      );
    }

    await recordAudit(client, {
      userId,
      entityType: 'INVOICE',
      entityId: newId,
      action: 'INVOICE_DUPLICATED',
      metadata: { source: invoiceId },
    });

    await client.query('COMMIT');
    return { invoiceId: newId, invoiceNumber };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function deleteInvoice(userId, invoiceId) {
  const result = await pool.query(
    `UPDATE invoices SET deleted_at = now(), updated_at = now()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [invoiceId, userId]
  );
  if (result.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');

  await recordAudit(null, {
    userId,
    entityType: 'INVOICE',
    entityId: invoiceId,
    action: 'INVOICE_DELETED',
  });
}

async function sendInvoice(userId, invoiceId) {
  const result = await pool.query(
    `SELECT status FROM invoices WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [invoiceId, userId]
  );
  if (result.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');
  if (result.rows[0].status !== 'DRAFT') throw new Error('INVALID_INVOICE_STATE');

  await pool.query(
    `UPDATE invoices
     SET status = 'SENT',
         issue_date = COALESCE(issue_date, now()),
         updated_at = now()
     WHERE id = $1`,
    [invoiceId]
  );

  await recordAudit(null, {
    userId,
    entityType: 'INVOICE',
    entityId: invoiceId,
    action: 'INVOICE_SENT',
  });

  return emailInvoiceToCustomer(userId, invoiceId);
}

// Generates the invoice PDF, emails it to the customer as an attachment, and
// records delivery status. Executed synchronously inline or inside BullMQ worker.
async function deliverInvoiceEmailNow(userId, invoiceId, opts = {}) {
  try {
    const [invRes, itemsRes, bizRes] = await Promise.all([
      pool.query(`SELECT * FROM invoices WHERE id = $1`, [invoiceId]),
      pool.query(
        `SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY position ASC NULLS LAST`,
        [invoiceId]
      ),
      pool.query(`SELECT * FROM business_profiles WHERE user_id = $1`, [userId]),
    ]);

    const invoice = invRes.rows[0];
    const business = bizRes.rows[0] || null;

    const pdfBuffer = await generateInvoicePdfBuffer(invoice, itemsRes.rows, business);

    const emailed = await sendInvoiceEmail({
      invoice,
      business,
      pdfBuffer,
      subject: opts.subject,
      message: opts.message,
    });

    await pool.query(
      `UPDATE invoices SET sent_at = now(), delivery_status = 'SENT', updated_at = now() WHERE id = $1`,
      [invoiceId]
    );

    return { emailed: !!emailed.sent, emailReason: emailed.reason || null };
  } catch (err) {
    console.error('Invoice email failed:', err.message);
    await pool.query(
      `UPDATE invoices SET delivery_status = 'FAILED', updated_at = now() WHERE id = $1`,
      [invoiceId]
    ).catch(() => {});
    return { emailed: false, emailReason: err.message || 'EMAIL_ERROR' };
  }
}

// Enqueues delivery when BullMQ/Redis is active, otherwise executes inline.
async function emailInvoiceToCustomer(userId, invoiceId, opts = {}) {
  return enqueueInvoiceEmail(
    { userId, invoiceId, opts },
    () => deliverInvoiceEmailNow(userId, invoiceId, opts)
  );
}

async function resendInvoice(userId, invoiceId, opts = {}) {
  const result = await pool.query(
    `SELECT status FROM invoices WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [invoiceId, userId]
  );
  if (result.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');
  if (!['SENT', 'OVERDUE'].includes(result.rows[0].status)) {
    // A paid (or draft/cancelled) invoice shouldn't be re-sent as an unpaid one.
    throw new Error('INVALID_INVOICE_STATE');
  }

  await recordAudit(null, {
    userId,
    entityType: 'INVOICE',
    entityId: invoiceId,
    action: 'INVOICE_RESENT',
  });

  return emailInvoiceToCustomer(userId, invoiceId, opts);
}

async function markInvoicePaid(userId, invoiceId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `SELECT id, status, total_amount, currency, payment_method
       FROM invoices
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [invoiceId, userId]
    );
    if (result.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');

    const invoice = result.rows[0];
    if (invoice.status !== 'SENT' && invoice.status !== 'OVERDUE') {
      throw new Error('INVALID_INVOICE_STATE');
    }

    await client.query(
      `UPDATE invoices SET status = 'PAID', paid_at = now(), updated_at = now() WHERE id = $1`,
      [invoiceId]
    );

    const method =
      invoice.payment_method && invoice.payment_method !== 'ONLINE'
        ? invoice.payment_method
        : 'BANK_TRANSFER';

    const updated = await client.query(
      `UPDATE payments
       SET provider = 'MANUAL', method = $2, amount = $3, currency = $4,
           status = 'SUCCESS', paid_at = now(), updated_at = now()
       WHERE invoice_id = $1
       RETURNING id`,
      [invoiceId, method, invoice.total_amount, invoice.currency]
    );

    if (updated.rowCount === 0) {
      await client.query(
        `INSERT INTO payments (invoice_id, user_id, provider, method, amount, currency, status, paid_at)
         VALUES ($1, $2, 'MANUAL', $3, $4, $5, 'SUCCESS', now())`,
        [invoiceId, userId, method, invoice.total_amount, invoice.currency]
      );
    }

    await recordAudit(client, {
      userId,
      entityType: 'INVOICE',
      entityId: invoiceId,
      action: 'INVOICE_MARKED_PAID',
      metadata: { method, provider: 'MANUAL' },
    });

    await client.query('COMMIT');

    // Send the same payment confirmation emails as an online payment
    // (customer receipt + optional owner notification). Best-effort / queued.
    enqueuePaymentNotifications(
      { invoiceId, userId },
      () => sendPaymentNotifications(invoiceId, userId)
    ).catch((e) => console.error('Payment notification failed:', e.message));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getInvoiceForPdf(userId, invoiceId) {
  const invoiceResult = await pool.query(
    `SELECT * FROM invoices WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [invoiceId, userId]
  );
  if (invoiceResult.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');

  const invoice = invoiceResult.rows[0];
  // An invoice that has been issued can be printed — including an overdue one,
  // which is precisely when a copy tends to be needed for chasing payment.
  if (!['SENT', 'OVERDUE', 'PAID'].includes(invoice.status)) {
    throw new Error('INVOICE_NOT_SENT');
  }

  const [itemsResult, businessResult] = await Promise.all([
    pool.query(
      `SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY position ASC NULLS LAST`,
      [invoiceId]
    ),
    pool.query(
      `SELECT * FROM business_profiles WHERE user_id = $1`,
      [userId]
    ),
  ]);

  return {
    invoice,
    items: itemsResult.rows,
    business: businessResult.rows[0] || null,
  };
}

/**
 * Transitions SENT invoices past their due date to OVERDUE.
 *
 * Nothing else in the system assigns this status, so without it an unpaid
 * invoice stays SENT forever and the overdue figures are always zero.
 *
 * Notes on the rule:
 *  - An invoice with no due date can never be overdue.
 *  - `due_date < CURRENT_DATE` means an invoice due today is not yet overdue;
 *    it becomes overdue the day after, since payment is due by end of day.
 *  - Only SENT moves. PAID and CANCELLED are terminal, and DRAFT was never
 *    billed to anyone.
 *
 * Called before reads that surface status, and by scripts/markOverdue.js for a
 * scheduled sweep. Scoping to one user keeps it a cheap indexed update that
 * usually matches no rows.
 *
 * @param {string|null} userId Restrict to one user, or null for all users.
 * @returns {Promise<number>} How many invoices were transitioned.
 */
async function markOverdueInvoices(userId = null) {
  const result = await pool.query(
    `UPDATE invoices
     SET status = 'OVERDUE', updated_at = now()
     WHERE status = 'SENT'
       AND due_date IS NOT NULL
       AND due_date < CURRENT_DATE
       AND deleted_at IS NULL
       ${userId ? 'AND user_id = $1' : ''}
     RETURNING id`,
    userId ? [userId] : []
  );
  return result.rowCount;
}

async function cancelInvoice(userId, invoiceId) {
  const result = await pool.query(
    `UPDATE invoices SET status = 'CANCELLED', updated_at = now()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       AND status IN ('DRAFT', 'SENT', 'OVERDUE')
     RETURNING id`,
    [invoiceId, userId]
  );
  if (result.rows.length === 0) {
    const check = await pool.query(
      `SELECT status FROM invoices WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
      [invoiceId, userId]
    );
    if (check.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');
    throw new Error('INVALID_INVOICE_STATE');
  }
  await recordAudit(null, {
    userId,
    entityType: 'INVOICE',
    entityId: invoiceId,
    action: 'INVOICE_CANCELLED',
  });
}

async function archiveInvoice(userId, invoiceId, archived = true) {
  const result = await pool.query(
    `UPDATE invoices SET archived_at = $3, updated_at = now()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id, archived_at`,
    [invoiceId, userId, archived ? new Date() : null]
  );
  if (result.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');
  await recordAudit(null, {
    userId,
    entityType: 'INVOICE',
    entityId: invoiceId,
    action: archived ? 'INVOICE_ARCHIVED' : 'INVOICE_UNARCHIVED',
  });
  return result.rows[0];
}

async function remindInvoice(userId, invoiceId) {
  const result = await pool.query(
    `SELECT status, invoice_number FROM invoices WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [invoiceId, userId]
  );
  if (result.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');
  const inv = result.rows[0];
  if (!['SENT', 'OVERDUE'].includes(inv.status)) {
    throw new Error('INVALID_INVOICE_STATE');
  }
  await recordAudit(null, {
    userId,
    entityType: 'INVOICE',
    entityId: invoiceId,
    action: 'INVOICE_REMINDER_SENT',
  });
  return emailInvoiceToCustomer(userId, invoiceId, {
    subject: `Payment reminder: Invoice ${inv.invoice_number}`,
    message: `This is a friendly reminder that invoice ${inv.invoice_number} is awaiting payment.`,
  });
}

async function listInvoices(userId, { status, type, q, from, to, archived, page, limit }) {
  // Keep stored status truthful before reporting it.
  await markOverdueInvoices(userId);

  const params = [userId];
  const conditions = ['user_id = $1', 'deleted_at IS NULL'];

  if (archived === 'true') {
    conditions.push('archived_at IS NOT NULL');
  } else if (archived !== 'all') {
    conditions.push('archived_at IS NULL');
  }

  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }
  if (type) {
    params.push(type);
    conditions.push(`type = $${params.length}`);
  }
  if (from) {
    params.push(from);
    conditions.push(`COALESCE(issue_date, created_at) >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`COALESCE(issue_date, created_at) < ($${params.length}::date + INTERVAL '1 day')`);
  }
  if (q) {
    params.push(`%${q}%`);
    conditions.push(
      `(invoice_number ILIKE $${params.length} OR client_name ILIKE $${params.length} OR COALESCE(client_company, '') ILIKE $${params.length})`
    );
  }

  const whereClause = conditions.join(' AND ');
  const listParams = [...params, limit, (page - 1) * limit];

  const [invoicesResult, countResult] = await Promise.all([
    pool.query(
      `SELECT id, invoice_number, client_name, client_email, type, status,
              currency, total_amount, issue_date, due_date, paid_at, archived_at, created_at, updated_at
       FROM invoices
       WHERE ${whereClause}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    ),
    pool.query(`SELECT COUNT(*) FROM invoices WHERE ${whereClause}`, params),
  ]);

  const total = parseInt(countResult.rows[0].count, 10);

  return {
    invoices: invoicesResult.rows,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPrevPage: page > 1,
    },
  };
}

async function getInvoiceById(userId, invoiceId) {
  await markOverdueInvoices(userId);

  const invoiceResult = await pool.query(
    `SELECT * FROM invoices WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [invoiceId, userId]
  );
  if (invoiceResult.rows.length === 0) throw new Error('INVOICE_NOT_FOUND');

  const [itemsResult, paymentResult, businessResult] = await Promise.all([
    pool.query(
      `SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY position ASC NULLS LAST`,
      [invoiceId]
    ),
    pool.query(`SELECT * FROM payments WHERE invoice_id = $1`, [invoiceId]),
    pool.query(`SELECT * FROM business_profiles WHERE user_id = $1`, [userId]),
  ]);

  return {
    invoice: invoiceResult.rows[0],
    items: itemsResult.rows,
    payment: paymentResult.rows[0] || null,
    business: businessResult.rows[0] || null,
  };
}

async function getInvoiceSummary(userId) {
  await markOverdueInvoices(userId);

  const result = await pool.query(
    `SELECT status, COUNT(*) as count
     FROM invoices
     WHERE user_id = $1 AND deleted_at IS NULL
     GROUP BY status`,
    [userId]
  );

  const base = { DRAFT: 0, SENT: 0, PAID: 0, OVERDUE: 0, CANCELLED: 0 };
  result.rows.forEach((row) => {
    base[row.status] = parseInt(row.count, 10);
  });
  return base;
}

module.exports = {
  createInvoice,
  updateInvoice,
  duplicateInvoice,
  deleteInvoice,
  cancelInvoice,
  archiveInvoice,
  sendInvoice,
  resendInvoice,
  deliverInvoiceEmailNow,
  remindInvoice,
  markInvoicePaid,
  getInvoiceForPdf,
  listInvoices,
  getInvoiceById,
  getInvoiceSummary,
  markOverdueInvoices,
};
