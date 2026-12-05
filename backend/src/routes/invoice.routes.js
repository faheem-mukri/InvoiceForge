const express = require('express');
const requireAuth = require('../middleware/requireAuth');
const { emailLimiter, invoiceCreateLimiter } = require('../middleware/authRateLimit');
const {
  createDraftInvoice,
  updateInvoiceController,
  duplicateInvoiceController,
  deleteInvoiceController,
  cancelInvoiceController,
  archiveInvoiceController,
  unarchiveInvoiceController,
  sendInvoiceController,
  resendInvoiceController,
  remindInvoiceController,
  markInvoicePaidController,
  downloadInvoicePdf,
  listInvoicesController,
  getInvoiceByIdController,
  getInvoiceSummaryController,
} = require('../controllers/invoice.controller');

const router = express.Router();

// Summary must come before /:invoiceId or Express matches it as an ID
router.get('/summary', requireAuth, getInvoiceSummaryController);

router.get('/', requireAuth, listInvoicesController);
router.post('/', requireAuth, invoiceCreateLimiter, createDraftInvoice);
router.get('/:invoiceId', requireAuth, getInvoiceByIdController);
router.put('/:invoiceId', requireAuth, updateInvoiceController);
router.delete('/:invoiceId', requireAuth, deleteInvoiceController);
router.post('/:invoiceId/duplicate', requireAuth, invoiceCreateLimiter, duplicateInvoiceController);
router.post('/:invoiceId/cancel', requireAuth, cancelInvoiceController);
router.post('/:invoiceId/archive', requireAuth, archiveInvoiceController);
router.post('/:invoiceId/unarchive', requireAuth, unarchiveInvoiceController);
router.post('/:invoiceId/send', requireAuth, emailLimiter, sendInvoiceController);
router.post('/:invoiceId/resend', requireAuth, emailLimiter, resendInvoiceController);
router.post('/:invoiceId/remind', requireAuth, emailLimiter, remindInvoiceController);
router.post('/:invoiceId/mark-paid', requireAuth, markInvoicePaidController);
router.get('/:invoiceId/pdf', requireAuth, downloadInvoicePdf);

module.exports = router;
