import { jsPDF } from 'jspdf';
import type { SchoolProfile } from '../types';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildLetterheadHtml(profile: SchoolProfile): string {
  const leftLogo = profile.logoPemda
    ? `<img src="${profile.logoPemda}" style="width:72px;height:72px;object-fit:contain;" />`
    : '';
  const rightLogo = profile.logoSekolah
    ? `<img src="${profile.logoSekolah}" style="width:72px;height:72px;object-fit:contain;" />`
    : '';
  return `
    <table style="width:100%;border:none;border-collapse:collapse;border-bottom:3px double #0f172a;padding-bottom:8px;margin-bottom:16px;">
      <tr>
        <td style="width:86px;border:none;text-align:left;vertical-align:middle;padding:4px 6px 10px 0;">${leftLogo}</td>
        <td style="border:none;text-align:center;vertical-align:middle;padding:4px 8px 10px 8px;line-height:1.28;font-family:'Times New Roman',serif;">
          <div style="font-size:11pt;font-weight:bold;letter-spacing:0.3px;">${escapeHtml(profile.pemda || '')}</div>
          <div style="font-size:11pt;font-weight:bold;letter-spacing:0.3px;">${escapeHtml(profile.dinas || '')}</div>
          <div style="font-size:15pt;font-weight:bold;margin:2px 0;">${escapeHtml(profile.namaSekolah || '')}</div>
          <div style="font-size:8.5pt;color:#334155;">NPSN: ${escapeHtml(profile.npsn || '-')} &middot; ${escapeHtml(profile.alamat || '')}</div>
          <div style="font-size:8.5pt;color:#334155;">Telp. ${escapeHtml(profile.telepon || '-')} &middot; ${escapeHtml(profile.emailWeb || '')}</div>
        </td>
        <td style="width:86px;border:none;text-align:right;vertical-align:middle;padding:4px 0 10px 6px;">${rightLogo}</td>
      </tr>
    </table>
  `;
}

export function buildSignatureHtml(profile: SchoolProfile): string {
  return `
    <div style="page-break-inside:avoid;break-inside:avoid;margin-top:28px;">
      <table style="width:100%;border:none;border-collapse:collapse;page-break-inside:avoid;break-inside:avoid;font-family:'Times New Roman',serif;font-size:10.5pt;">
        <tr style="page-break-inside:avoid;break-inside:avoid;">
          <td style="width:50%;border:none;text-align:left;vertical-align:top;padding:0 16px 0 0;">
            <div>Mengetahui,</div>
            <div>Kepala ${escapeHtml(profile.namaSekolah || 'Sekolah')}</div>
            <div style="height:60px;"></div>
            <div style="font-weight:bold;text-decoration:underline;">${escapeHtml(profile.namaKepsek || '..............................')}</div>
            <div style="font-size:9.5pt;">NIP. ${escapeHtml(profile.nipKepsek || '-')}</div>
          </td>
          <td style="width:50%;border:none;text-align:left;vertical-align:top;padding:0 0 0 36px;">
            <div>${escapeHtml(profile.kotaTtd || 'Kota')}, ${escapeHtml(profile.tanggalTtd || '')}</div>
            <div>Guru Mata Pelajaran Bahasa Inggris</div>
            <div style="height:60px;"></div>
            <div style="font-weight:bold;text-decoration:underline;">${escapeHtml(profile.namaGuru || '..............................')}</div>
            <div style="font-size:9.5pt;">NIP/NUPTK. ${escapeHtml(profile.nipGuru || '-')}</div>
          </td>
        </tr>
      </table>
    </div>
  `;
}

export function exportHtmlToWord(filename: string, bodyHtml: string, profile?: SchoolProfile): void {
  const safeName = filename.endsWith('.doc') ? filename : `${filename}.doc`;
  const header = profile ? buildLetterheadHtml(profile) : '';
  const footer = profile ? buildSignatureHtml(profile) : '';
  const docContent = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<title>${escapeHtml(filename)}</title>
<style>
  @page { size: A4; margin: 1.8cm 1.8cm; }
  body { font-family: 'Times New Roman', Georgia, serif; font-size: 10.5pt; color: #111827; line-height: 1.4; }
  h1, h2, h3, h4 { color: #0f172a; margin-top: 14px; margin-bottom: 6px; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 12px; }
  th, td { border: 1px solid #334155; padding: 5px 7px; text-align: left; vertical-align: top; font-size: 9.5pt; }
  th { background-color: #e2e8f0; font-weight: bold; }
  p { margin: 4px 0 8px 0; }
  ul, ol { margin: 4px 0 8px 20px; }
</style>
</head>
<body>
${header}
${bodyHtml}
${footer}
</body>
</html>`;

  const blob = new Blob(['\ufeff', docContent], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const safeName = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  const csvCell = (val: string | number): string => {
    const s = String(val ?? '').replace(/\r?\n/g, ' ');
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ];
  const blob = new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const safeName = filename.endsWith('.json') ? filename : `${filename}.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function copyPlainText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch {
      document.body.removeChild(ta);
      return false;
    }
  }
}

export function printElementDocument(
  coverMode = false,
  orientation: 'portrait' | 'landscape' = 'portrait',
): void {
  const styleId = 'dito-print-orientation';
  const existing = document.getElementById(styleId);
  if (existing) existing.remove();

  let tempStyle: HTMLStyleElement | null = null;
  if (!coverMode && orientation === 'landscape') {
    tempStyle = document.createElement('style');
    tempStyle.id = styleId;
    tempStyle.textContent = '@media print { @page { size: A4 landscape; margin: 10mm 12mm; } }';
    document.head.appendChild(tempStyle);
  }

  if (coverMode) {
    document.body.classList.add('printing-cover');
  }

  const cleanup = () => {
    if (coverMode) {
      document.body.classList.remove('printing-cover');
    }
    if (tempStyle) {
      tempStyle.remove();
      tempStyle = null;
    }
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  window.print();
  // Fallback cleanup in environments where afterprint does not fire reliably
  setTimeout(cleanup, 1200);
}

export function exportPromptToWord(
  filename: string,
  title: string,
  promptText: string,
  profile?: SchoolProfile,
): void {
  const safeBody = `
    <h2 style="text-align:center;margin-bottom:4px;font-size:13pt;">${escapeHtml(title)}</h2>
    ${
      profile
        ? `<p style="text-align:center;margin-top:0;font-size:9.5pt;color:#475569;">${escapeHtml(profile.namaSekolah || '')}${profile.namaGuru ? ` &middot; ${escapeHtml(profile.namaGuru)}` : ''}${profile.tahunAjaran ? ` &middot; TA ${escapeHtml(profile.tahunAjaran)}` : ''}</p>`
        : ''
    }
    <div style="border:1px solid #cbd5e1;background:#f8fafc;padding:12px 14px;font-family:'Courier New',monospace;font-size:9.5pt;line-height:1.45;white-space:pre-wrap;">${escapeHtml(promptText).replace(/\r?\n/g, '<br/>')}</div>
  `;
  exportHtmlToWord(filename, safeBody, profile);
}

export function exportPromptToPdf(
  filename: string,
  title: string,
  promptText: string,
  profile?: SchoolProfile,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const maxWidth = pageWidth - marginX * 2;
  let y = 16;

  // Header / School identity
  if (profile) {
    doc.setFont('times', 'bold');
    doc.setFontSize(10);
    if (profile.pemda) {
      doc.text(profile.pemda.toUpperCase(), pageWidth / 2, y, { align: 'center' });
      y += 4.5;
    }
    if (profile.dinas) {
      doc.text(profile.dinas.toUpperCase(), pageWidth / 2, y, { align: 'center' });
      y += 5;
    }
    if (profile.namaSekolah) {
      doc.setFontSize(13);
      doc.text(profile.namaSekolah.toUpperCase(), pageWidth / 2, y, { align: 'center' });
      y += 4.5;
    }
    doc.setFont('times', 'normal');
    doc.setFontSize(8.5);
    const metaParts = [
      profile.npsn ? `NPSN: ${profile.npsn}` : '',
      profile.alamat || '',
      profile.telepon ? `Telp. ${profile.telepon}` : '',
    ].filter(Boolean);
    if (metaParts.length > 0) {
      doc.text(metaParts.join(' · '), pageWidth / 2, y, { align: 'center' });
      y += 4;
    }
    doc.setLineWidth(0.6);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 1.2;
    doc.setLineWidth(0.2);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 8;
  }

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  const titleLines = doc.splitTextToSize(title, maxWidth);
  doc.text(titleLines, pageWidth / 2, y, { align: 'center' });
  y += titleLines.length * 5.5 + 1.5;

  if (profile?.namaGuru || profile?.tahunAjaran) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const sub = [
      profile.namaGuru ? `Guru: ${profile.namaGuru}` : '',
      profile.tahunAjaran ? `TA ${profile.tahunAjaran}` : '',
    ].filter(Boolean).join(' · ');
    doc.text(sub, pageWidth / 2, y, { align: 'center' });
    doc.setTextColor(15, 23, 42);
    y += 6;
  }

  // Prompt content
  doc.setFont('courier', 'normal');
  doc.setFontSize(9);
  const contentLines = doc.splitTextToSize(promptText, maxWidth);
  const lineHeight = 4.2;
  for (const line of contentLines) {
    if (y + lineHeight > pageHeight - 18) {
      doc.addPage();
      y = 16;
    }
    doc.text(line, marginX, y);
    y += lineHeight;
  }

  // Signature block
  if (profile) {
    if (y + 38 > pageHeight - 14) {
      doc.addPage();
      y = 18;
    } else {
      y += 10;
    }
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    const colRight = pageWidth / 2 + 8;

    doc.text('Mengetahui,', marginX, y);
    doc.text(`${profile.kotaTtd || 'Kota'}, ${profile.tanggalTtd || ''}`, colRight, y);
    y += 5;
    doc.text(`Kepala ${profile.namaSekolah || 'Sekolah'}`, marginX, y);
    doc.text('Guru Mata Pelajaran Bahasa Inggris', colRight, y);
    y += 18;

    doc.setFont('times', 'bold');
    const kepsekName = profile.namaKepsek || '..............................';
    const guruName = profile.namaGuru || '..............................';
    doc.text(kepsekName, marginX, y);
    doc.text(guruName, colRight, y);
    doc.setLineWidth(0.3);
    doc.line(marginX, y + 0.8, marginX + doc.getTextWidth(kepsekName), y + 0.8);
    doc.line(colRight, y + 0.8, colRight + doc.getTextWidth(guruName), y + 0.8);
    y += 4.5;

    doc.setFont('times', 'normal');
    doc.setFontSize(9);
    doc.text(`NIP. ${profile.nipKepsek || '-'}`, marginX, y);
    doc.text(`NIP/NUPTK. ${profile.nipGuru || '-'}`, colRight, y);
  }

  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  doc.save(safeName);
}
