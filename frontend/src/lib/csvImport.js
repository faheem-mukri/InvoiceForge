/**
 * Lightweight RFC-4180 CSV parser & row mappers for Clients and Products bulk import.
 * Pure JS with zero external runtime dependencies so it works identically in browser and Node tests.
 */

export function parseCsvRows(text) {
  const input = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && input[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
  }

  return rows;
}

function normalizeHeader(h) {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

function rowsToObjects(rows) {
  if (rows.length < 2) return [];
  const headers = rows[0].map(normalizeHeader);
  return rows.slice(1).map((cells) => {
    const obj = {};
    headers.forEach((key, idx) => {
      if (key) obj[key] = cells[idx] ?? '';
    });
    return obj;
  });
}

export function parseClientsCsv(text) {
  const records = rowsToObjects(parseCsvRows(text));
  return records
    .map((r) => ({
      client_name: r.client_name || r.name || r.contact_name || '',
      company_name: r.company_name || r.company || '',
      email: r.email || r.client_email || '',
      phone: r.phone || r.mobile || '',
      billing_address: r.billing_address || r.address || '',
      shipping_address: r.shipping_address || '',
      notes: r.notes || '',
    }))
    .filter((c) => c.client_name.trim().length > 0);
}

export function parseProductsCsv(text, defaultCurrency = 'USD') {
  const records = rowsToObjects(parseCsvRows(text));
  return records
    .map((r) => {
      const majorPrice = parseFloat(r.unit_price || r.price || r.rate || '0');
      const unitPrice = Number.isFinite(majorPrice) && majorPrice >= 0 ? Math.round(majorPrice * 100) : 0;
      const rawType = String(r.type || 'SERVICE').toUpperCase();
      return {
        name: r.name || r.item_name || r.product_name || '',
        description: r.description || '',
        sku: r.sku || '',
        type: rawType === 'PRODUCT' ? 'PRODUCT' : 'SERVICE',
        unit: r.unit || '',
        unitPrice,
        currency: String(r.currency || defaultCurrency || 'USD').toUpperCase(),
        taxRate: Math.max(0, parseFloat(r.tax_rate || r.tax || '0') || 0),
        isActive: r.is_active === undefined ? true : !['false', '0', 'no'].includes(String(r.is_active).toLowerCase()),
      };
    })
    .filter((p) => p.name.trim().length > 0);
}
