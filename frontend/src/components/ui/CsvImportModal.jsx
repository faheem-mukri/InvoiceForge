'use client';

import { useState } from 'react';
import { Upload, FileSpreadsheet } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import Spinner from '@/components/ui/Spinner';

export default function CsvImportModal({
  open,
  onClose,
  title,
  sampleHeaders,
  parseFn,
  onImportRow,
  onComplete,
}) {
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseFn(String(reader.result || ''));
        if (!parsed.length) {
          setError('No valid rows found. Check that your CSV includes headers and at least one data row.');
          setRows([]);
          return;
        }
        setRows(parsed);
      } catch {
        setError('Could not read this CSV file.');
        setRows([]);
      }
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    if (!rows.length) return;
    setImporting(true);
    setError('');
    let imported = 0;
    let failed = 0;
    for (const item of rows) {
      try {
        await onImportRow(item);
        imported += 1;
      } catch {
        failed += 1;
      }
    }
    setImporting(false);
    onComplete?.({ imported, failed });
    setRows([]);
    setFileName('');
    onClose();
  }

  function handleClose() {
    if (importing) return;
    setRows([]);
    setFileName('');
    setError('');
    onClose();
  }

  return (
    <Modal open={open} onClose={handleClose} title={title} size="md">
      <div className="space-y-4">
        <div className="rounded-lg border border-border bg-secondary/40 p-3 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <FileSpreadsheet className="h-4 w-4 text-primary" />
            Expected CSV columns
          </div>
          <p className="font-mono text-[11px] text-muted-foreground break-all">
            {sampleHeaders}
          </p>
        </div>

        {error && <Alert variant="error">{error}</Alert>}

        <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border p-6 cursor-pointer hover:border-primary/60 transition-colors">
          <Upload className="h-6 w-6 text-muted-foreground mb-2" />
          <span className="text-xs font-medium text-foreground">
            {fileName || 'Choose a .csv file from your computer'}
          </span>
          <span className="text-[11px] text-muted-foreground mt-0.5">
            Max recommended batch: 250 rows
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            disabled={importing}
            className="sr-only"
          />
        </label>

        {rows.length > 0 && (
          <p className="text-xs text-foreground">
            Ready to import <span className="font-semibold">{rows.length}</span> row{rows.length === 1 ? '' : 's'}.
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="ghost" onClick={handleClose} disabled={importing}>
            Cancel
          </Button>
          <Button type="button" onClick={handleImport} disabled={!rows.length || importing}>
            {importing ? (
              <>
                <Spinner size={14} /> Importing…
              </>
            ) : (
              `Import ${rows.length || ''}`.trim()
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
