import React, { useRef, useState } from 'react';
import {
  Copy,
  Check,
  FileText,
  FileSpreadsheet,
  Save,
  Eye,
  Download,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { PrintPreviewModal } from './PrintPreviewModal';
import { exportElementToPdf, type PdfOrientation } from '../utils/pdfExport';
import { printElementDocument } from '../utils/exporters';

interface DocActionBarProps {
  onCopy: () => Promise<void> | void;
  onPrint: () => void;
  onExportWord: () => void;
  onExportCsv?: () => void;
  csvLabel?: string;
  onSave?: () => void;
  savedLabel?: string;
  pdfFilename?: string;
  previewTitle?: string;
  defaultOrientation?: PdfOrientation;
}

export function DocActionBar({
  onCopy,
  onPrint,
  onExportWord,
  onExportCsv,
  csvLabel = 'Export Excel (.csv)',
  onSave,
  savedLabel,
  pdfFilename,
  previewTitle,
  defaultOrientation = 'portrait',
}: DocActionBarProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewSource, setPreviewSource] = useState<HTMLElement | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfDone, setPdfDone] = useState(false);
  const [pdfError, setPdfError] = useState('');

  const locatePrintableContainer = (): HTMLElement | null => {
    const el = barRef.current?.closest('.print-container') as HTMLElement | null;
    if (el) return el;
    return document.querySelector('.print-container') as HTMLElement | null;
  };

  const resolveFilename = (): string => {
    if (pdfFilename) return pdfFilename;
    const container = locatePrintableContainer();
    const heading = container?.querySelector('h1, h2')?.textContent?.trim();
    return heading ? heading.slice(0, 60) : 'Dokumen_DITO';
  };

  const handleCopy = async () => {
    await onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleOpenPreview = () => {
    const container = locatePrintableContainer();
    if (!container) {
      onPrint();
      return;
    }
    setPdfError('');
    setPreviewSource(container);
    setPreviewOpen(true);
  };

  const handleDirectPdf = async () => {
    const container = locatePrintableContainer();
    if (!container || pdfLoading) return;
    setPdfLoading(true);
    setPdfError('');
    try {
      await exportElementToPdf(container, {
        filename: resolveFilename(),
        orientation: defaultOrientation,
        marginMm: defaultOrientation === 'landscape' ? 8 : 10,
      });
      setPdfDone(true);
      setTimeout(() => setPdfDone(false), 2400);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Gagal membuat file PDF.');
      setTimeout(() => setPdfError(''), 4000);
    } finally {
      setPdfLoading(false);
    }
  };

  const handlePrintFromPreview = (orientation: PdfOrientation) => {
    if (orientation === 'landscape') {
      printElementDocument(false, 'landscape');
    } else {
      onPrint();
    }
  };

  return (
    <>
      <div
        ref={barRef}
        className="no-print flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200"
      >
        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
          <span>
            {savedLabel || 'Klik teks atau sel tabel untuk mengedit, lalu klik Pratinjau Cetak atau Unduh PDF.'}
          </span>
          {pdfError && (
            <span className="inline-flex items-center gap-1 text-red-700 font-medium">
              <AlertCircle className="w-3.5 h-3.5" />
              {pdfError}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onSave && (
            <button
              type="button"
              onClick={onSave}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Tersalin' : 'Salin Teks'}
          </button>
          <button
            type="button"
            onClick={onExportWord}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-blue-700" />
            Export Word (.doc)
          </button>
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              {csvLabel}
            </button>
          )}
          <button
            type="button"
            disabled={pdfLoading}
            onClick={handleDirectPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {pdfLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : pdfDone ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Download className="w-3.5 h-3.5 text-rose-600" />
            )}
            {pdfLoading ? 'Membuat PDF...' : pdfDone ? 'PDF Terunduh' : 'Unduh PDF'}
          </button>
          <button
            type="button"
            onClick={handleOpenPreview}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-amber-300" />
            Pratinjau &amp; Cetak
          </button>
        </div>
      </div>

      <PrintPreviewModal
        open={previewOpen}
        sourceEl={previewSource}
        title={previewTitle || 'Pratinjau Dokumen Siap Cetak'}
        filename={resolveFilename()}
        defaultOrientation={defaultOrientation}
        onClose={() => setPreviewOpen(false)}
        onPrint={handlePrintFromPreview}
      />
    </>
  );
}
