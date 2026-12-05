const { generateInvoicePdf } = require("../pdf/invoicePdf");

function validationError(res, code, message) {
  return res.status(400).json({ success: false, error: { code, message } });
}

/**
 * Guest invoice: validates the payload, generates a PDF on the fly and streams
 * it back. Nothing is persisted — this is a fire-and-forget anonymous flow.
 *
 * All money values are integers in the smallest currency unit (cents).
 */
async function createGuestInvoice(req, res) {
  try {
    const {
      type,
      invoice_number,
      business_name,
      business_email,
      template,
      client_name,
      client_email,
      client_address,
      currency,
      tax_amount,
      discount_amount,
      payment_method,
      due_date,
      notes,
      items,
    } = req.body;

    if (!client_name || !currency || !items) {
      return validationError(
        res,
        "MISSING_FIELD",
        "client_name, currency, and items are required"
      );
    }

    if (type && !["PRODUCT", "SERVICE"].includes(type)) {
      return validationError(res, "INVALID_TYPE", "type must be PRODUCT or SERVICE");
    }

    if (
      payment_method &&
      !["COD", "BANK_TRANSFER", "ONLINE"].includes(payment_method)
    ) {
      return validationError(
        res,
        "INVALID_PAYMENT_METHOD",
        "payment_method must be COD, BANK_TRANSFER, or ONLINE"
      );
    }

    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      return validationError(res, "INVALID_ITEMS", "items must be a non-empty array of up to 100 items");
    }

    if (
      String(client_name).length > 200 ||
      (client_address && String(client_address).length > 1000) ||
      (business_name && String(business_name).length > 200) ||
      (notes && String(notes).length > 1000)
    ) {
      return validationError(res, "VALIDATION_ERROR", "Field length exceeds maximum allowed");
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || !String(item.description || "").trim() || item.quantity == null || item.unit_price == null) {
        return validationError(
          res,
          "INVALID_ITEM",
          `Item at index ${i} is missing description, quantity, or unit_price`
        );
      }
      const qty = Number(item.quantity);
      const unitPrice = Number(item.unit_price);
      if (!Number.isInteger(qty) || qty <= 0 || qty > 1_000_000) {
        return validationError(
          res,
          "INVALID_ITEM",
          `Item at index ${i} must have a valid positive integer quantity`
        );
      }
      if (!Number.isInteger(unitPrice) || unitPrice < 0 || unitPrice > 1_000_000_000) {
        return validationError(
          res,
          "INVALID_ITEM",
          `Item at index ${i} must have a valid integer unit_price >= 0`
        );
      }
    }

    const taxAmount = Number(tax_amount ?? 0);
    const discountAmount = Number(discount_amount ?? 0);

    if (
      !Number.isInteger(taxAmount) ||
      !Number.isInteger(discountAmount) ||
      taxAmount < 0 ||
      discountAmount < 0
    ) {
      return validationError(
        res,
        "INVALID_AMOUNT",
        "tax and discount must be non-negative integers"
      );
    }

    const subtotal = items.reduce(
      (sum, item) => sum + item.quantity * item.unit_price,
      0
    );
    const totalAmount = subtotal + taxAmount - discountAmount;

    if (totalAmount < 0) {
      return validationError(
        res,
        "INVALID_AMOUNT",
        "total cannot be negative (check the discount amount)"
      );
    }

    // Build an in-memory invoice shaped like the persisted entity so the PDF
    // generator can be reused as-is. Nothing is written to the database.
    const invoice = {
      invoice_number: invoice_number || `GUEST-${Date.now()}`,
      status: "DRAFT",
      type: type || "PRODUCT",
      client_name,
      client_email: client_email || null,
      client_address: client_address || null,
      currency,
      subtotal,
      tax_amount: taxAmount,
      discount_amount: discountAmount,
      total_amount: totalAmount,
      payment_method: payment_method || null,
      notes: notes ? String(notes).trim() : null,
      issue_date: new Date(),
      due_date: due_date || null,
      paid_at: null,
    };

    const safeTemplate = ["CLASSIC", "MODERN", "MINIMAL"].includes(String(template || "").toUpperCase())
      ? String(template).toUpperCase()
      : "CLASSIC";

    const guestBusiness =
      business_name || business_email || safeTemplate !== "CLASSIC"
        ? {
            business_name: business_name ? String(business_name).trim() : null,
            business_email: business_email ? String(business_email).trim() : null,
            invoice_template: safeTemplate,
          }
        : null;

    const pdfItems = items.map((item, i) => ({
      description: item.description,
      quantity: item.quantity,
      unit_price: item.unit_price,
      total_price: item.quantity * item.unit_price,
      position: i + 1,
    }));

    await generateInvoicePdf(invoice, pdfItems, res, guestBusiness);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        error: {
          code: "PDF_GENERATION_FAILED",
          message: "Could not generate guest invoice PDF.",
        },
      });
    }
  }
}

module.exports = { createGuestInvoice };
