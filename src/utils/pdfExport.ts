import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';

export type PdfOrientation = 'portrait' | 'landscape';

export interface PdfExportOptions {
  filename: string;
  orientation?: PdfOrientation;
  marginMm?: number;
}

/**
 * Normalizes a filename to end with .pdf and removes characters unsafe for downloads.
 */
export function sanitizePdfFilename(filename: string): string {
  const cleaned = filename
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_');
  const base = cleaned || 'Dokumen_DITO';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

/**
 * Clones a printable DOM container and transforms it into a crisp, static print-ready node:
 * - Removes `.no-print` elements
 * - Reveals `.print-only` elements
 * - Replaces `<select>`, `<input>`, and `<textarea>` with live plain-text values (read from sourceEl)
 * - Strips editable outlines and relaxes horizontal overflow clipping so wide tables show fully
 */
export function buildCleanPrintClone(sourceEl: HTMLElement): HTMLElement {
  const clone = sourceEl.cloneNode(true) as HTMLElement;

  // Read live form values from source BEFORE stripping `.no-print` so indices match 1:1
  const srcSelects = Array.from(sourceEl.querySelectorAll('select'));
  const clnSelects = Array.from(clone.querySelectorAll('select'));
  clnSelects.forEach((clnSel, idx) => {
    const srcSel = srcSelects[idx];
    if (!srcSel) return;
    const selectedText = srcSel.options[srcSel.selectedIndex]?.text ?? srcSel.value ?? '';
    const span = document.createElement('span');
    span.textContent = selectedText;
    span.className = 'inline-block align-middle';
    // Preserve mono / bold hints if present
    if (clnSel.className.includes('font-mono')) span.classList.add('font-mono');
    if (clnSel.className.includes('font-bold') || clnSel.className.includes('font-semibold')) {
      span.classList.add('font-semibold');
    }
    if (clnSel.className.includes('text-center')) span.classList.add('text-center');
    if (clnSel.className.includes('text-[9.5px]')) span.style.fontSize = '9.5px';
    if (clnSel.className.includes('text-xs')) span.style.fontSize = '12px';
    span.style.color = '#0f172a';
    clnSel.replaceWith(span);
  });

  const srcInputs = Array.from(sourceEl.querySelectorAll('input'));
  const clnInputs = Array.from(clone.querySelectorAll('input'));
  clnInputs.forEach((clnInp, idx) => {
    const srcInp = srcInputs[idx];
    if (!srcInp) return;
    if (srcInp.type === 'hidden') {
      clnInp.remove();
      return;
    }
    if (srcInp.type === 'checkbox' || srcInp.type === 'radio') {
      const span = document.createElement('span');
      span.textContent = srcInp.checked ? '☑' : '☐';
      clnInp.replaceWith(span);
      return;
    }
    const span = document.createElement('span');
    span.textContent = srcInp.value || '';
    span.className = 'inline-block align-middle';
    span.style.color = '#0f172a';
    clnInp.replaceWith(span);
  });

  const srcTextareas = Array.from(sourceEl.querySelectorAll('textarea'));
  const clnTextareas = Array.from(clone.querySelectorAll('textarea'));
  clnTextareas.forEach((clnTa, idx) => {
    const srcTa = srcTextareas[idx];
    if (!srcTa) return;
    const div = document.createElement('div');
    div.textContent = srcTa.value || '';
    div.style.whiteSpace = 'pre-wrap';
    div.style.color = '#0f172a';
    clnTa.replaceWith(div);
  });

  // Remove interactive / UI-only chrome
  clone.querySelectorAll('.no-print').forEach((el) => el.remove());

  // Reveal print-only elements
  clone.querySelectorAll<HTMLElement>('.print-only').forEach((el) => {
    el.classList.remove('print-only');
    const tag = el.tagName.toLowerCase();
    if (tag === 'span' || tag === 'strong' || tag === 'em' || tag === 'b' || tag === 'i') {
      el.style.display = 'inline';
    } else if (tag === 'tr') {
      el.style.display = 'table-row';
    } else if (tag === 'td' || tag === 'th') {
      el.style.display = 'table-cell';
    } else {
      el.style.display = 'block';
    }
  });

  // Remove editable affordances
  clone.querySelectorAll<HTMLElement>('[contenteditable]').forEach((el) => {
    el.removeAttribute('contenteditable');
    el.classList.remove('doc-editable');
    el.style.boxShadow = 'none';
    el.style.outline = 'none';
  });

  // Expand overflow containers so wide tables (like Promes) are never clipped
  clone.classList.remove('overflow-hidden', 'overflow-x-auto', 'overflow-y-auto', 'shadow-xs', 'shadow-md', 'shadow-lg', 'border', 'rounded-md', 'rounded-lg');
  clone.style.boxShadow = 'none';
  clone.style.border = 'none';
  clone.style.borderRadius = '0';
  clone.style.backgroundColor = '#ffffff';
  clone.style.maxWidth = 'none';
  clone.style.width = '100%';
  clone.style.overflow = 'visible';

  clone.querySelectorAll<HTMLElement>('.overflow-x-auto, .overflow-hidden').forEach((el) => {
    el.classList.remove('overflow-x-auto', 'overflow-hidden');
    el.style.overflow = 'visible';
  });

  // Clean table styling inside print preview/PDF
  clone.querySelectorAll<HTMLTableElement>('table').forEach((tbl) => {
    tbl.style.width = '100%';
    tbl.style.borderCollapse = 'collapse';
  });

  return clone;
}

async function waitForImages(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 2500);
      });
    }),
  );
}

/**
 * Generates and downloads a crisp multi-page A4 PDF from a printable DOM container.
 * Uses html2canvas-pro so modern Tailwind v4 oklch()/oklab() colors render accurately.
 */
export async function exportElementToPdf(
  sourceEl: HTMLElement,
  options: PdfExportOptions,
): Promise<void> {
  const orientation: PdfOrientation = options.orientation || 'portrait';
  const marginMm = options.marginMm ?? 10;

  // A4 dimensions in mm
  const pageWidthMm = orientation === 'portrait' ? 210 : 297;
  const pageHeightMm = orientation === 'portrait' ? 297 : 210;
  const contentWidthMm = pageWidthMm - marginMm * 2;
  const contentHeightMm = pageHeightMm - marginMm * 2;

  // Offscreen render width matched to crisp A4 proportions
  const renderWidthPx = orientation === 'portrait' ? 794 : 1123;
  const scale = 2;

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-14000px';
  host.style.top = '0';
  host.style.width = `${renderWidthPx}px`;
  host.style.backgroundColor = '#ffffff';
  host.style.padding = '8px 10px';
  host.style.boxSizing = 'border-box';
  host.style.zIndex = '-1';
  host.setAttribute('aria-hidden', 'true');

  const clone = buildCleanPrintClone(sourceEl);
  clone.style.padding = '0';
  clone.style.margin = '0';
  host.appendChild(clone);
  document.body.appendChild(host);

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await waitForImages(clone);
    // Allow layout to settle before measuring page-break coordinates
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const hostRect = host.getBoundingClientRect();
    const pxPerMm = renderWidthPx / contentWidthMm;
    const pageContentHeightPx = contentHeightMm * pxPerMm;

    // Collect explicit break markers and avoid-break ranges in host CSS pixels
    const forcedBreaks = Array.from(clone.querySelectorAll<HTMLElement>('.print-page-break'))
      .map((el) => Math.round(el.getBoundingClientRect().top - hostRect.top))
      .filter((y) => y > 40)
      .sort((a, b) => a - b);

    const avoidBlocks = Array.from(clone.querySelectorAll<HTMLElement>('.print-avoid-break, tr'))
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          top: Math.round(rect.top - hostRect.top),
          bottom: Math.round(rect.bottom - hostRect.top),
          height: Math.round(rect.height),
        };
      })
      .filter((b) => b.height > 12 && b.height < pageContentHeightPx * 0.92);

    const canvas = await html2canvas(host, {
      scale,
      backgroundColor: '#ffffff',
      useCORS: true,
      allowTaint: false,
      logging: false,
      windowWidth: renderWidthPx,
    });

    const totalHeightCssPx = canvas.height / scale;

    // Compute smart slice boundaries (in CSS pixels)
    const slices: Array<{ startY: number; endY: number }> = [];
    let currentY = 0;

    while (currentY < totalHeightCssPx - 2) {
      const maxEndY = currentY + pageContentHeightPx;

      // 1) Check forced page break inside this page window
      const forcedInWindow = forcedBreaks.find((by) => by > currentY + 40 && by < maxEndY - 8);
      if (forcedInWindow !== undefined) {
        slices.push({ startY: currentY, endY: forcedInWindow });
        currentY = forcedInWindow;
        continue;
      }

      if (maxEndY >= totalHeightCssPx) {
        slices.push({ startY: currentY, endY: totalHeightCssPx });
        break;
      }

      // 2) Try nudging break point above an atomic row/block that straddles maxEndY
      let cutY = maxEndY;
      for (const blk of avoidBlocks) {
        if (blk.top < cutY && blk.bottom > cutY && blk.top > currentY + pageContentHeightPx * 0.35) {
          cutY = Math.min(cutY, blk.top - 4);
        }
      }

      // Fallback safeguard so we always advance
      if (cutY <= currentY + 40) {
        cutY = maxEndY;
      }

      slices.push({ startY: currentY, endY: cutY });
      currentY = cutY;
    }

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    slices.forEach((slice, idx) => {
      if (idx > 0) pdf.addPage('a4', orientation);
      const srcY = Math.max(0, Math.round(slice.startY * scale));
      const srcH = Math.max(1, Math.min(canvas.height - srcY, Math.round((slice.endY - slice.startY) * scale)));

      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = canvas.width;
      pageCanvas.height = srcH;
      const ctx = pageCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(canvas, 0, srcY, canvas.width, srcH, 0, 0, canvas.width, srcH);
      }

      const sliceHeightMm = (srcH / scale) / pxPerMm;
      const imgData = pageCanvas.toDataURL('image/jpeg', 0.94);
      pdf.addImage(imgData, 'JPEG', marginMm, marginMm, contentWidthMm, sliceHeightMm, undefined, 'FAST');

      // Subtle footer page number when document spans multiple pages
      if (slices.length > 1) {
        pdf.setFontSize(7.5);
        pdf.setTextColor(120, 130, 145);
        pdf.text(
          `Halaman ${idx + 1} dari ${slices.length}`,
          pageWidthMm - marginMm,
          pageHeightMm - 4.2,
          { align: 'right' },
        );
      }
    });

    pdf.save(sanitizePdfFilename(options.filename));
  } finally {
    document.body.removeChild(host);
  }
}
