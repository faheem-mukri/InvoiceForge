import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { client, registerUser, createInvoice, createSentInvoice } from '../helpers/api.js';
import { getPool } from '../helpers/testDb.js';

describe('Analytics, Excel export, Invoice actions, and Admin RBAC', () => {
  it('returns personal analytics and exports valid Excel (.xlsx) and CSV reports', async () => {
    const { agent } = await registerUser();
    await agent.put('/business').send({ business_name: 'Analytics Co', default_currency: 'USD' });
    const inv = await createSentInvoice(agent, { currency: 'USD' });
    await agent.post(`/invoices/${inv.invoiceId}/mark-paid`).send({ method: 'CASH' });

    const overview = await agent.get('/analytics?months=6');
    expect(overview.status).toBe(200);
    expect(overview.body.data.summary.collected).toBe(500000);
    expect(overview.body.data.summary.collectionRate).toBe(100);
    expect(overview.body.data.monthly).toHaveLength(6);
    expect(overview.body.data.topClients).toHaveLength(1);

    const xlsxRes = await agent
      .get('/analytics/export?months=6&format=xlsx')
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml');

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxRes.body);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Summary',
      'Monthly Breakdown',
      'Invoices',
      'Top Clients',
    ]);

    const csvRes = await agent.get('/analytics/export?months=6&format=csv');
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Invoice #');
  });

  it('supports archiving, unarchiving, and cancelling invoices', async () => {
    const { agent } = await registerUser();
    const { invoiceId } = await createInvoice(agent);

    const arch = await agent.post(`/invoices/${invoiceId}/archive`);
    expect(arch.status).toBe(200);

    const activeList = await agent.get('/invoices');
    expect(activeList.body.data.invoices).toHaveLength(0);

    const archivedList = await agent.get('/invoices?archived=true');
    expect(archivedList.body.data.invoices).toHaveLength(1);

    const unarch = await agent.post(`/invoices/${invoiceId}/unarchive`);
    expect(unarch.status).toBe(200);

    const cancelled = await agent.post(`/invoices/${invoiceId}/cancel`);
    expect(cancelled.status).toBe(200);

    const detail = await agent.get(`/invoices/${invoiceId}`);
    expect(detail.body.data.invoice.status).toBe('CANCELLED');
  });

  it('does not expose any legacy /admin/* endpoints inside the user API', async () => {
    const regular = await registerUser();
    const res = await regular.agent.get('/admin/overview');
    expect(res.status).toBe(404);
  });
});
