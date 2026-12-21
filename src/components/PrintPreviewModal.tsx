import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Printer,
  Download,
  Loader2,
  Check,
  ZoomIn,
  ZoomOut,
  FileText,
  RectangleVertical,
  RectangleHorizontal,
  AlertCircle,
} from 'lucide-react';
import { buildCleanPrintClone, exportElementToPdf, type PdfOrientation } from '../utils/pdfExport';

interface PrintPreviewModalProps {
  open: boolean;
  sourceEl: HTMLElement | null;
  title?: string;
  filename: string;
  defaultOrientation?: PdfOrientation;
  onClose: () => void;
  onPrint: (orientation: PdfOrientation) => void;
}

const ZOOM_STEPS = [60, 75, 90, 100, 115, 130];

export function PrintPreviewModal({
  open,
  sourceEl,
  title = 'Pratinjau Dokumen Siap Cetak',
  filename,
  defaultOrientation = 'portrait',
  onClose,
  onPrint,
}: PrintPreviewModalProps) {
  const previewMountRef = useRef<HTMLDivElement>(null);
  const [orientation, setOrientation] = useState<PdfOrientation>(defaultOrientation);
  const [zoom, setZoom] = useState(100);
  const [exporting, setExporting] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [pdfError, setPdfError] = useState('');

  useEffect(() => {
    if (open) {
      setOrientation(defaultOrientation);
      setPdfError('');
      setDownloaded(false);
      // Pick a comfortable default zoom on narrow screens
      if (window.innerWidth < 640) {
        setZoom(60);
      } else if (window.innerWidth < 1024) {
        setZoom(75);
      } else {
        setZoom(defaultOrientation === 'landscape' ? 90 : 100);
      }
    }
  }, [open, defaultOrientation]);

  useEffect(() => {
    if (!open || !sourceEl || !previewMountRef.current) return;
    const mount = previewMountRef.current;
    mount.innerHTML = '';
    const cleaned = buildCleanPrintClone(sourceEl);
    cleaned.style.padding = '0';
    cleaned.style.margin = '0';
    mount.appendChild(cleaned);
  }, [open, sourceEl, orientation]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleDownloadPdf = async () => {
    if (!sourceEl || exporting) return;
    setExporting(true);
    setPdfError('');
    try {
      await exportElementToPdf(sourceEl, {
        filename,
        orientation,
        marginMm: orientation === 'landscape' ? 8 : 10,
      });
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2600);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? `Gagal membuat PDF: ${err.message}`
          : 'Gagal membuat file PDF. Silakan gunakan tombol Cetak Sekarang.',
      );
    } finally {
      setExporting(false);
    }
  };

  const handlePrintNow = () => {
    onClose();
    // Wait one tick so the modal backdrop unmounts before the browser print dialog opens
    setTimeout(() => onPrint(orientation), 80);
  };

  const stepZoom = (dir: -1 | 1) => {
    const idx = ZOOM_STEPS.findIndex((z) => z >= zoom);
    if (idx === -1) {
      setZoom(dir === -1 ? ZOOM_STEPS[ZOOM_STEPS.length - 1] : 130);
      return;
    }
    const nextIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + dir));
    setZoom(ZOOM_STEPS[nextIdx]);
  };

  const sheetWidthMm = orientation === 'portrait' ? 210 : 297;
  const sheetMinHeightMm = orientation === 'portrait' ? 297 : 210;

  return createPortal(
    <div
      className="no-print fixed inset-0 z-50 flex flex-col bg-slate-900/75 backdrop-blur-[2px] animate-overlay-fade"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Top Toolbar */}
      <div className="shrink-0 bg-[#0f1f4b] text-white border-b border-white/10 px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2.5 shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4 text-amber-300" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold leading-tight truncate">{title}</h2>
            <p className="text-[11px] text-slate-300 truncate">
              {filename.endsWith('.pdf') ? filename : `${filename}.pdf`} · A4 {orientation === 'portrait' ? 'Portrait' : 'Landscape'}
            </p>
          </div>
        </div>

        {/* Orientation & Zoom Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center bg-white/10 rounded-md p-0.5 border border-white/10">
            <button
              type="button"
              onClick={() => setOrientation('portrait')}
              title="A4 Portrait (Berdiri)"
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                orientation === 'portrait'
                  ? 'bg-white text-[#0f1f4b] font-semibold'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <RectangleVertical className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Portrait</span>
            </button>
            <button
              type="button"
              onClick={() => setOrientation('landscape')}
              title="A4 Landscape (Mendatar)"
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                orientation === 'landscape'
                  ? 'bg-white text-[#0f1f4b] font-semibold'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              <RectangleHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Landscape</span>
            </button>
          </div>

          <div className="inline-flex items-center gap-1 bg-white/10 rounded-md px-1 py-0.5 border border-white/10">
            <button
              type="button"
              onClick={() => stepZoom(-1)}
              aria-label="Perkecil pratinjau"
              className="p-1 text-slate-200 hover:text-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono tabular-nums min-w-[38px] text-center">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => stepZoom(1)}
              aria-label="Perbesar pratinjau"
              className="p-1 text-slate-200 hover:text-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : downloaded ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            {exporting ? 'Menyusun PDF...' : downloaded ? 'PDF Terunduh' : 'Unduh PDF'}
          </button>

          <button
            type="button"
            onClick={handlePrintNow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-amber-400 text-[#0f1f4b] hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Sekarang
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau"
            className="p-1.5 rounded-md text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Info & Error strip */}
      <div className="shrink-0 bg-slate-800 text-slate-200 px-4 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
        <span>
          Pratinjau di bawah menampilkan tampilan bersih tanpa tombol edit, siap dicetak ke kertas A4 atau diunduh sebagai file PDF.
        </span>
        {pdfError && (
          <span className="inline-flex items-center gap-1.5 text-red-300 font-medium">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            {pdfError}
          </span>
        )}
      </div>

      {/* Scrollable Paper Desk */}
      <div className="flex-1 overflow-auto bg-slate-300/90 p-4 sm:p-8">
        <div
          className="mx-auto transition-transform duration-150 origin-top"
          style={{
            width: `${sheetWidthMm}mm`,
            transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
          }}
        >
          <div
            className="bg-white text-slate-900 shadow-2xl border border-slate-300 rounded-[2px] font-serif"
            style={{
              width: `${sheetWidthMm}mm`,
              minHeight: `${sheetMinHeightMm}mm`,
              padding: orientation === 'landscape' ? '10mm 12mm' : '12mm 14mm',
              boxSizing: 'border-box',
            }}
          >
            <div ref={previewMountRef} className="w-full" />
          </div>
          <div className="h-12" />
        </div>
      </div>
    </div>,
    document.body,
  );
}
