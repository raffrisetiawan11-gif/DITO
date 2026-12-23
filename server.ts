import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '5mb' }));

const PORT = Number(process.env.PORT || 3000);
const MODEL = 'gemini-helium';

function readServerGeminiApiKey(): string {
  const directCandidates = [process.env.GEMINI_API_KEY, process.env.GOOGLE_API_KEY];
  for (const raw of directCandidates) {
    const cleaned = String(raw || '').trim().replace(/^["']|["']$/g, '').trim();
    if (cleaned) return cleaned;
  }
  // Handle accidental leading/trailing whitespace in env var names on hosting dashboards
  for (const [k, v] of Object.entries(process.env)) {
    const trimmedKey = k.trim();
    if (trimmedKey === 'GEMINI_API_KEY' || trimmedKey === 'GOOGLE_API_KEY') {
      const cleaned = String(v || '').trim().replace(/^["']|["']$/g, '').trim();
      if (cleaned) return cleaned;
    }
  }
  return '';
}

function getAiClient(): GoogleGenAI {
  const apiKey = readServerGeminiApiKey();
  if (!apiKey) {
    const vercelEnv = String(process.env.VERCEL_ENV || 'production');
    throw new Error(
      IS_VERCEL
        ? `GEMINI_API_KEY belum terbaca di server Vercel (environment: "${vercelEnv}"). Pastikan: (1) nama variabel persis GEMINI_API_KEY di proyek Vercel yang aktif, (2) environment "${vercelEnv}" dicentang, dan (3) sudah klik Redeploy terbaru (bukan deployment lama) — sebaiknya uncheck "Use existing Build Cache".`
        : 'GEMINI_API_KEY belum dikonfigurasi pada server (Settings > Secrets).',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface ParsedApiError {
  statusCode?: number;
  rawMessage: string;
  upstreamMessage: string;
  upstreamStatus: string;
  reasons: string[];
}

function extractApiErrorDetails(err: unknown): ParsedApiError {
  const obj = (err && typeof err === 'object' ? err : {}) as Record<string, unknown>;
  const statusCode =
    typeof obj.statusCode === 'number'
      ? obj.statusCode
      : typeof obj.status === 'number'
        ? obj.status
        : undefined;
  const rawMessage = err instanceof Error ? err.message : String(err || 'Terjadi kesalahan pada server.');
  let upstreamMessage = '';
  let upstreamStatus = '';
  const reasons: string[] = [];

  const inspectPayload = (payload: unknown): void => {
    if (!payload) return;
    if (typeof payload === 'string') {
      const trimmed = payload.trim();
      if (!trimmed) return;
      try {
        inspectPayload(JSON.parse(trimmed));
      } catch {
        if (!upstreamMessage) upstreamMessage = trimmed.slice(0, 400);
      }
      return;
    }
    if (Array.isArray(payload)) {
      for (const item of payload) inspectPayload(item);
      return;
    }
    if (typeof payload === 'object') {
      const rec = payload as Record<string, unknown>;
      const nestedErr = (rec.error && typeof rec.error === 'object' ? rec.error : rec) as Record<string, unknown>;
      if (typeof nestedErr.message === 'string' && nestedErr.message.trim() && !upstreamMessage) {
        upstreamMessage = nestedErr.message.trim();
      }
      if (typeof nestedErr.status === 'string' && nestedErr.status.trim() && !upstreamStatus) {
        upstreamStatus = nestedErr.status.trim();
      }
      if (Array.isArray(nestedErr.details)) {
        for (const d of nestedErr.details) {
          if (d && typeof d === 'object' && typeof (d as Record<string, unknown>).reason === 'string') {
            reasons.push(String((d as Record<string, unknown>).reason));
          }
        }
      }
    }
  };

  inspectPayload(obj.body);
  inspectPayload(obj.error);

  return { statusCode, rawMessage, upstreamMessage, upstreamStatus, reasons };
}

async function generateStructuredJson(
  systemInstruction: string,
  userPrompt: string,
  schema: Record<string, unknown>,
): Promise<unknown> {
  const ai = getAiClient();
  let lastError: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: MODEL,
        input: userPrompt,
        system_instruction: systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error('Respons AI kosong. Silakan coba kembali.');
      }
      return JSON.parse(text);
    } catch (err: unknown) {
      lastError = err;
      const info = extractApiErrorDetails(err);
      const combined = `${info.rawMessage} ${info.upstreamMessage} ${info.upstreamStatus} ${info.reasons.join(' ')}`;
      if (
        info.statusCode === 400 ||
        info.statusCode === 401 ||
        info.statusCode === 403 ||
        info.statusCode === 404 ||
        combined.includes('API_KEY_INVALID') ||
        combined.includes('PERMISSION_DENIED') ||
        combined.includes('INVALID_ARGUMENT')
      ) {
        break;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Gagal memanggil Gemini API.');
}

function sendApiError(res: Response, err: unknown): void {
  const info = extractApiErrorDetails(err);
  const combined = `${info.rawMessage} ${info.upstreamMessage} ${info.upstreamStatus} ${info.reasons.join(' ')}`;
  console.error('[DITO API Error]', {
    statusCode: info.statusCode,
    upstreamStatus: info.upstreamStatus,
    reasons: info.reasons,
    upstreamMessage: info.upstreamMessage || info.rawMessage,
  });

  let status = 500;
  let userMessage = info.upstreamMessage || info.rawMessage;

  if (
    info.reasons.includes('API_KEY_INVALID') ||
    combined.includes('API_KEY_INVALID') ||
    combined.includes('API key not valid') ||
    combined.includes('PERMISSION_DENIED') ||
    info.statusCode === 401 ||
    info.statusCode === 403
  ) {
    status = 403;
    userMessage = IS_VERCEL
      ? 'API Key Gemini di Vercel tidak valid atau tidak memiliki izin. Buka Vercel Settings → Environment Variables, perbarui GEMINI_API_KEY (tanpa tanda kutip/spasi), lalu lakukan Redeploy.'
      : 'API Key Gemini tidak valid atau belum memiliki izin. Periksa panel Settings → Secrets.';
  } else if (
    combined.includes('RESOURCE_EXHAUSTED') ||
    info.statusCode === 429
  ) {
    status = 429;
    userMessage = 'Kuota permintaan Gemini API sedang penuh. Tunggu beberapa saat lalu coba lagi.';
  } else if (
    combined.includes('NOT_FOUND') ||
    info.statusCode === 404
  ) {
    status = 404;
    userMessage = `Model AI "${MODEL}" tidak tersedia pada API Key ini. Detail: ${info.upstreamMessage || info.rawMessage}`;
  } else if (info.statusCode === 400 || combined.includes('INVALID_ARGUMENT')) {
    status = 400;
    const cleanDetail = info.upstreamMessage || 'Permintaan ditolak oleh layanan AI (400 INVALID_ARGUMENT).';
    userMessage = cleanDetail.includes('httpMeta')
      ? 'Permintaan ke layanan AI ditolak (400). Periksa kembali isian formulir dan pastikan GEMINI_API_KEY valid.'
      : `Permintaan ke AI gagal: ${cleanDetail}`;
  } else if (userMessage.includes('httpMeta')) {
    userMessage = 'Gagal terhubung ke layanan AI. Silakan coba beberapa saat lagi.';
  }

  res.status(status).json({ error: userMessage });
}

// 1. Generator Perangkat Ajar (CP, ATP, Prota, Promes Rinci, KKTP — 1 Tahun Penuh Ganjil & Genap)
app.post('/api/generate/perangkat', async (req: Request, res: Response) => {
  try {
    const kelas = String(req.body?.kelas || '8').trim();
    const jpPerPekan = Math.max(2, Math.min(8, Number(req.body?.jpPerPekan) || 4));
    const fokusTopik = String(req.body?.fokusTopik || '').trim();
    const catatanSekolah = String(req.body?.catatanSekolah || '').trim();
    const profilLulusan: string[] =
      Array.isArray(req.body?.profilLulusan) && req.body.profilLulusan.length > 0
        ? req.body.profilLulusan.map((p: unknown) => String(p).trim()).filter(Boolean)
        : ['Penalaran Kritis', 'Kolaborasi', 'Kreativitas', 'Komunikasi'];

    const defaultPekanEfektif = [
      { bulan: 'Jul', namaLengkap: 'Juli', semester: 'Ganjil', totalPekan: 5, pekanTidakEfektif: 2, keteranganTidakEfektif: 'Libur & MPLS' },
      { bulan: 'Agu', namaLengkap: 'Agustus', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
      { bulan: 'Sep', namaLengkap: 'September', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 1, keteranganTidakEfektif: 'STS Ganjil' },
      { bulan: 'Okt', namaLengkap: 'Oktober', semester: 'Ganjil', totalPekan: 5, pekanTidakEfektif: 1, keteranganTidakEfektif: 'Proyek P5 / Jeda' },
      { bulan: 'Nov', namaLengkap: 'November', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
      { bulan: 'Des', namaLengkap: 'Desember', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 2, keteranganTidakEfektif: 'SAS & Libur Sem.' },
      { bulan: 'Jan', namaLengkap: 'Januari', semester: 'Genap', totalPekan: 5, pekanTidakEfektif: 1, keteranganTidakEfektif: 'Libur Awal Tahun' },
      { bulan: 'Feb', namaLengkap: 'Februari', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
      { bulan: 'Mar', namaLengkap: 'Maret', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 1, keteranganTidakEfektif: 'STS Genap / Libur' },
      { bulan: 'Apr', namaLengkap: 'April', semester: 'Genap', totalPekan: 5, pekanTidakEfektif: 1, keteranganTidakEfektif: 'Proyek P5 / Libur' },
      { bulan: 'Mei', namaLengkap: 'Mei', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
      { bulan: 'Jun', namaLengkap: 'Juni', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 2, keteranganTidakEfektif: 'SAT & Libur Kenaikan' },
    ];

    const pekanEfektif = Array.isArray(req.body?.pekanEfektif) && req.body.pekanEfektif.length === 12
      ? req.body.pekanEfektif
      : defaultPekanEfektif;

    const ganjilEf = pekanEfektif.filter((b: { semester: string }) => b.semester === 'Ganjil');
    const genapEf = pekanEfektif.filter((b: { semester: string }) => b.semester === 'Genap');

    const sumPekan = (arr: Array<{ totalPekan: number; pekanTidakEfektif: number }>) =>
      arr.reduce((acc, m) => acc + Math.max(0, Number(m.totalPekan) - Number(m.pekanTidakEfektif)), 0);

    const pekanGanjil = sumPekan(ganjilEf);
    const pekanGenap = sumPekan(genapEf);
    const totalJpGanjil = pekanGanjil * jpPerPekan;
    const totalJpGenap = pekanGenap * jpPerPekan;
    const totalJpSetahun = totalJpGanjil + totalJpGenap;

    const calendarSummary = pekanEfektif
      .map(
        (m: { semester: string; namaLengkap: string; totalPekan: number; pekanTidakEfektif: number; keteranganTidakEfektif: string }) => {
          const ef = Math.max(0, Number(m.totalPekan) - Number(m.pekanTidakEfektif));
          return `- ${m.semester} ${m.namaLengkap}: ${m.totalPekan} pekan, tidak efektif ${m.pekanTidakEfektif} (${m.keteranganTidakEfektif || '-'}) => ${ef} pekan efektif (${ef * jpPerPekan} JP)`;
        },
      )
      .join('\n');

    const systemInstruction =
      'Anda adalah pakar kurikulum senior MGMP Bahasa Inggris SMP Indonesia (Kurikulum Merdeka - Fase D, mengacu pada Keputusan Kepala BSKAP Kemendikdasmen Nomor 046/H/KR/2025 dan Pembelajaran Mendalam). Susun dokumen perangkat ajar LENGKAP 1 TAHUN (Semester Ganjil dan Semester Genap sekaligus) yang konsisten secara matematis antara Kalender Pekan Efektif, ATP, Prota (Ganjil + Genap), Promes Rinci (matriks mingguan), dan KKTP. Gunakan Bahasa Indonesia profesional untuk uraian pedagogis dan istilah Bahasa Inggris resmi untuk materi/genre teks.';

    const userPrompt = `Susun perangkat ajar lengkap 1 Tahun Ajaran (Semester Ganjil DAN Genap) Bahasa Inggris SMP:
- Kelas: ${kelas} (Fase D)
- Beban belajar: ${jpPerPekan} JP per pekan
- Pekan Efektif Semester Ganjil: ${pekanGanjil} pekan (${totalJpGanjil} JP)
- Pekan Efektif Semester Genap: ${pekanGenap} pekan (${totalJpGenap} JP)
- Total Alokasi 1 Tahun: ${totalJpSetahun} JP
Rincian Pekan Efektif per Bulan:
${calendarSummary}
${catatanSekolah ? `- Catatan tambahan: ${catatanSekolah}` : ''}

Aturan WAJIB:
1. CP mengikuti rumusan resmi Keputusan Kepala BSKAP Kemendikdasmen Nomor 046/H/KR/2025 untuk Bahasa Inggris Fase D (tepat 3 elemen):
   - Menyimak - Berbicara (Listening - Speaking): "Memahami alur informasi secara keseluruhan, gagasan utama dan informasi rinci dari teks lisan tentang topik sehari-hari atau yang sesuai dengan minat; menggunakan bahasa Inggris untuk mengungkapkan gagasan dan pengalaman dalam berbagai jenis teks secara lisan tentang topik yang dibahas dengan menggunakan kalimat sederhana dan majemuk baik formal maupun informal sesuai konteks."
   - Membaca - Memirsa (Reading - Viewing): "Memahami alur informasi, informasi tersurat dan tersirat dari berbagai jenis teks tertulis atau teks multimodal tentang topik sehari-hari atau yang sesuai dengan minat dan meresponnya sesuai konteks."
   - Menulis - Mempresentasikan (Writing - Presenting): "Mengomunikasikan gagasan dan pengalaman mereka dalam berbagai jenis teks secara tertulis atau teks multimodal tentang topik sehari-hari atau yang sesuai dengan minat dengan mulai menggunakan kalimat sederhana dan majemuk dengan struktur teks dan unsur kebahasaan yang tepat; mengungkapkan pendapat dan mempertahankan argumen tentang suatu isu terkait topik sehari-hari atau yang sesuai dengan minat."
   Jangan mencantumkan beban jam (JP), fokus topik tertentu, atau 8 Dimensi Profil Lulusan di dalam deskripsi CP.
2. ATP merupakan turunan langsung dari CP dan mencakup 10–12 Tujuan Pembelajaran berurutan untuk 1 tahun: 5–6 TP berlabel semester "Ganjil" (total JP mendekati atau sama dengan ${totalJpGanjil} JP, kode ${kelas}.1 s.d. ${kelas}.5/6) dan 5–6 TP berlabel semester "Genap" (total JP mendekati atau sama dengan ${totalJpGenap} JP). Gunakan angka genap (4, 6, 8, 12, 16, 20). Untuk setiap baris ATP WAJIB isi:
   - "capaianPembelajaran": kutipan/ringkasan CP resmi BSKAP No. 046/H/KR/2025 yang sesuai dengan "elemen" baris tersebut.
   - "indikatorTp": indikator ketercapaian TP (IKTP) yang terukur & konkret (untuk menu TP turunan ATP).
   Tidak perlu mengisi daftar 8 Dimensi Profil Lulusan pada ATP (cukup string kosong "" untuk "profilPelajar").
3. Prota memuat SEMUA TP Semester "Ganjil" dan "Genap" secara urut dan konsisten dengan ATP (elemen, kodeTp, materiPokok, alokasiJp).
4. PromesRinci ("promesDetail") memuat setiap materi dari ATP/Prota dengan array "pekan" berisi TEPAT 30 string (6 bulan × 5 minggu per bulan; indeks 0–4 = bulan 1, 5–9 = bulan 2, ..., 25–29 = bulan 6). Isi slot minggu aktif dengan string JP seperti "${jpPerPekan}" (dan "" untuk minggu kosong). Total angka pada "pekan" tiap baris harus sesuai dengan nilai "jp" baris tersebut!
5. KKTP berisi deskripsi 4 interval ketercapaian untuk setiap TP.`;

    const schema = {
      type: 'object',
      properties: {
        kelas: { type: 'string' },
        semester: { type: 'string' },
        totalJp: { type: 'number' },
        catatanKurikulum: { type: 'string' },
        cp: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              elemen: { type: 'string' },
              deskripsi: { type: 'string' },
            },
            required: ['elemen', 'deskripsi'],
          },
        },
        atp: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kode: { type: 'string' },
              semester: { type: 'string', enum: ['Ganjil', 'Genap'] },
              elemen: { type: 'string' },
              capaianPembelajaran: { type: 'string' },
              tujuanPembelajaran: { type: 'string' },
              indikatorTp: { type: 'string' },
              materiPokok: { type: 'string' },
              profilPelajar: { type: 'string' },
              jp: { type: 'number' },
            },
            required: ['kode', 'semester', 'elemen', 'capaianPembelajaran', 'tujuanPembelajaran', 'indikatorTp', 'materiPokok', 'jp'],
          },
        },
        prota: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              no: { type: 'number' },
              semester: { type: 'string', enum: ['Ganjil', 'Genap'] },
              kodeTp: { type: 'string' },
              elemen: { type: 'string' },
              materiPokok: { type: 'string' },
              alokasiJp: { type: 'number' },
            },
            required: ['no', 'semester', 'kodeTp', 'elemen', 'materiPokok', 'alokasiJp'],
          },
        },
        promesDetail: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              no: { type: 'number' },
              semester: { type: 'string', enum: ['Ganjil', 'Genap'] },
              kodeTp: { type: 'string' },
              materiPokok: { type: 'string' },
              jp: { type: 'number' },
              pekan: { type: 'array', items: { type: 'string' } },
              keterangan: { type: 'string' },
            },
            required: ['no', 'semester', 'kodeTp', 'materiPokok', 'jp', 'pekan', 'keterangan'],
          },
        },
        kktp: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kodeTp: { type: 'string' },
              semester: { type: 'string', enum: ['Ganjil', 'Genap'] },
              tujuanPembelajaran: { type: 'string' },
              perluBimbingan: { type: 'string' },
              cukup: { type: 'string' },
              baik: { type: 'string' },
              sangatBaik: { type: 'string' },
            },
            required: ['kodeTp', 'semester', 'tujuanPembelajaran', 'perluBimbingan', 'cukup', 'baik', 'sangatBaik'],
          },
        },
      },
      required: ['kelas', 'semester', 'totalJp', 'catatanKurikulum', 'cp', 'atp', 'prota', 'promesDetail', 'kktp'],
    };

    const result = (await generateStructuredJson(systemInstruction, userPrompt, schema)) as Record<string, unknown>;

    // Ensure promesDetail arrays have exact length 30 and compute legacy promes summary for compatibility
    const rawDetail = Array.isArray(result.promesDetail) ? result.promesDetail : [];
    const normalizedDetail = rawDetail.map((row: Record<string, unknown>, idx: number) => {
      const pekanArr = Array.isArray(row.pekan) ? row.pekan.map((x) => String(x ?? '')) : [];
      while (pekanArr.length < 30) pekanArr.push('');
      return {
        no: Number(row.no) || idx + 1,
        semester: row.semester === 'Genap' ? 'Genap' : 'Ganjil',
        kodeTp: String(row.kodeTp || `${kelas}.${idx + 1}`),
        materiPokok: String(row.materiPokok || ''),
        jp: Number(row.jp) || 0,
        pekan: pekanArr.slice(0, 30),
        keterangan: String(row.keterangan || ''),
      };
    });

    const promesLegacy = normalizedDetail.map((row) => {
      const bulanNames =
        row.semester === 'Ganjil'
          ? ['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
          : ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'];
      const dist: string[] = [];
      for (let m = 0; m < 6; m++) {
        const sum = row.pekan.slice(m * 5, m * 5 + 5).reduce((a, v) => a + (Number(v) || 0), 0);
        dist.push(sum > 0 ? String(sum) : '-');
      }
      return {
        no: row.no,
        materiPokok: row.materiPokok,
        jp: row.jp,
        bulan: bulanNames,
        distribusi: dist,
      };
    });

    res.json({
      data: {
        ...result,
        semester: 'Ganjil & Genap (1 Tahun)',
        jpPerPekan,
        totalJp: totalJpSetahun,
        pekanEfektif,
        promesDetail: normalizedDetail,
        promes: promesLegacy,
      },
    });
  } catch (err) {
    sendApiError(res, err);
  }
});

// 1b. Generator Bagian Tunggal Perangkat Ajar (CP / ATP / Prota / Promes / KKTP)
app.post('/api/generate/perangkat-section', async (req: Request, res: Response) => {
  try {
    const section = String(req.body?.section || '').trim().toLowerCase();
    if (!['cp', 'atp', 'prota', 'promes', 'kktp'].includes(section)) {
      res.status(400).json({ error: 'Bagian perangkat tidak valid. Pilih: cp, atp, prota, promes, atau kktp.' });
      return;
    }

    const kelas = String(req.body?.kelas || '8').trim();
    const jpPerPekan = Math.max(2, Math.min(8, Number(req.body?.jpPerPekan) || 4));
    const fokusTopik = String(req.body?.fokusTopik || '').trim();
    const catatanSekolah = String(req.body?.catatanSekolah || '').trim();
    const profilLulusan: string[] =
      Array.isArray(req.body?.profilLulusan) && req.body.profilLulusan.length > 0
        ? req.body.profilLulusan.map((p: unknown) => String(p).trim()).filter(Boolean)
        : ['Penalaran Kritis', 'Kolaborasi', 'Kreativitas', 'Komunikasi'];

    const pekanEfektif = Array.isArray(req.body?.pekanEfektif) && req.body.pekanEfektif.length === 12
      ? req.body.pekanEfektif
      : [
          { bulan: 'Jul', namaLengkap: 'Juli', semester: 'Ganjil', totalPekan: 5, pekanTidakEfektif: 2, keteranganTidakEfektif: 'Libur & MPLS' },
          { bulan: 'Agu', namaLengkap: 'Agustus', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
          { bulan: 'Sep', namaLengkap: 'September', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 1, keteranganTidakEfektif: 'STS Ganjil' },
          { bulan: 'Okt', namaLengkap: 'Oktober', semester: 'Ganjil', totalPekan: 5, pekanTidakEfektif: 1, keteranganTidakEfektif: 'Proyek P5 / Jeda' },
          { bulan: 'Nov', namaLengkap: 'November', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
          { bulan: 'Des', namaLengkap: 'Desember', semester: 'Ganjil', totalPekan: 4, pekanTidakEfektif: 2, keteranganTidakEfektif: 'SAS & Libur Sem.' },
          { bulan: 'Jan', namaLengkap: 'Januari', semester: 'Genap', totalPekan: 5, pekanTidakEfektif: 1, keteranganTidakEfektif: 'Libur Awal Tahun' },
          { bulan: 'Feb', namaLengkap: 'Februari', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
          { bulan: 'Mar', namaLengkap: 'Maret', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 1, keteranganTidakEfektif: 'STS Genap / Libur' },
          { bulan: 'Apr', namaLengkap: 'April', semester: 'Genap', totalPekan: 5, pekanTidakEfektif: 1, keteranganTidakEfektif: 'Proyek P5 / Libur' },
          { bulan: 'Mei', namaLengkap: 'Mei', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 0, keteranganTidakEfektif: '-' },
          { bulan: 'Jun', namaLengkap: 'Juni', semester: 'Genap', totalPekan: 4, pekanTidakEfektif: 2, keteranganTidakEfektif: 'SAT & Libur Kenaikan' },
        ];

    const sumPekan = (arr: Array<{ totalPekan: number; pekanTidakEfektif: number }>) =>
      arr.reduce((acc, m) => acc + Math.max(0, Number(m.totalPekan) - Number(m.pekanTidakEfektif)), 0);

    const pekanGanjil = sumPekan(pekanEfektif.filter((b: { semester: string }) => b.semester === 'Ganjil'));
    const pekanGenap = sumPekan(pekanEfektif.filter((b: { semester: string }) => b.semester === 'Genap'));
    const totalJpGanjil = pekanGanjil * jpPerPekan;
    const totalJpGenap = pekanGenap * jpPerPekan;

    const existingAtp = Array.isArray(req.body?.existingAtp) ? req.body.existingAtp : [];
    const atpRefText =
      existingAtp.length > 0
        ? `\nDaftar TP/ATP yang sudah dibuat guru (jadikan acuan utama):\n${existingAtp
            .map(
              (a: { semester?: string; kode?: string; elemen?: string; tujuanPembelajaran?: string; materiPokok?: string; jp?: number }) =>
                `- [${a.semester || 'Ganjil'}] ${a.kode || ''} | ${a.elemen || ''} | ${a.materiPokok || ''} | ${a.jp || 0} JP | TP: ${a.tujuanPembelajaran || ''}`,
            )
            .join('\n')}`
        : '';

    const contextHeader = `Kelas: ${kelas} (Fase D, SMP)
Beban belajar: ${jpPerPekan} JP/pekan
Target Semester Ganjil: ${pekanGanjil} pekan efektif (${totalJpGanjil} JP)
Target Semester Genap: ${pekanGenap} pekan efektif (${totalJpGenap} JP)
${catatanSekolah ? `Catatan konteks sekolah: ${catatanSekolah}` : ''}${atpRefText}`;

    const systemInstruction =
      section === 'cp'
        ? 'Anda adalah pakar kurikulum senior MGMP Bahasa Inggris SMP Indonesia. Sajikan Capaian Pembelajaran (CP) resmi Bahasa Inggris Fase D sesuai Keputusan Kepala BSKAP Kemendikdasmen Nomor 046/H/KR/2025 secara akurat dan utuh tanpa menambahkan beban jam mengajar (JP), fokus topik tertentu, atau daftar 8 Dimensi Profil Lulusan.'
        : 'Anda adalah pakar kurikulum senior MGMP Bahasa Inggris SMP Indonesia (Kurikulum Merdeka - Fase D, mengacu pada Keputusan Kepala BSKAP Kemendikdasmen Nomor 046/H/KR/2025 dan Pembelajaran Mendalam dengan 8 Dimensi Profil Lulusan). Susun HANYA bagian perangkat ajar yang diminta secara lengkap, rapi, akurat, dan siap cetak.';

    let userPrompt = '';
    let schema: Record<string, unknown> = {};

    if (section === 'cp') {
      userPrompt = `Sajikan Capaian Pembelajaran (CP) resmi Bahasa Inggris SMP/MTs/Program Paket B Fase D (Kelas ${kelas}) berdasarkan **Keputusan Kepala BSKAP Kemendikdasmen Nomor 046/H/KR/2025**.${catatanSekolah ? `\nCatatan konteks: ${catatanSekolah}` : ''}

Aturan WAJIB:
1. Tepat 3 elemen resmi Fase D sesuai BSKAP Nomor 046/H/KR/2025:
   - "Menyimak - Berbicara (Listening - Speaking)": Memahami alur informasi secara keseluruhan, gagasan utama dan informasi rinci dari teks lisan tentang topik sehari-hari atau yang sesuai dengan minat; menggunakan bahasa Inggris untuk mengungkapkan gagasan dan pengalaman dalam berbagai jenis teks secara lisan tentang topik yang dibahas dengan menggunakan kalimat sederhana dan majemuk baik formal maupun informal sesuai konteks.
   - "Membaca - Memirsa (Reading - Viewing)": Memahami alur informasi, informasi tersurat dan tersirat dari berbagai jenis teks tertulis atau teks multimodal tentang topik sehari-hari atau yang sesuai dengan minat dan meresponnya sesuai konteks.
   - "Menulis - Mempresentasikan (Writing - Presenting)": Mengomunikasikan gagasan dan pengalaman mereka dalam berbagai jenis teks secara tertulis atau teks multimodal tentang topik sehari-hari atau yang sesuai dengan minat dengan mulai menggunakan kalimat sederhana dan majemuk dengan struktur teks dan unsur kebahasaan yang tepat; mengungkapkan pendapat dan mempertahankan argumen tentang suatu isu terkait topik sehari-hari atau yang sesuai dengan minat.
2. Pertahankan rumusan resmi pemerintah tersebut secara utuh dan akurat (jangan diubah menjadi daftar JP, fokus topik khusus, atau 8 Dimensi Profil Lulusan).`;
      schema = {
        type: 'object',
        properties: {
          cp: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                elemen: { type: 'string' },
                deskripsi: { type: 'string' },
              },
              required: ['elemen', 'deskripsi'],
            },
          },
        },
        required: ['cp'],
      };
    } else if (section === 'atp') {
      const existingCp = Array.isArray(req.body?.existingCp) ? req.body.existingCp : [];
      const cpRefText =
        existingCp.length > 0
          ? `\nAcuan CP resmi yang harus diturunkan:\n${existingCp
              .map((c: { elemen?: string; deskripsi?: string }) => `- ${c.elemen || ''}: ${c.deskripsi || ''}`)
              .join('\n')}`
          : '';
      const atpContextHeader = `Kelas: ${kelas} (Fase D, SMP)
Total JP Semester Ganjil: ${totalJpGanjil} JP (${pekanGanjil} pekan efektif)
Total JP Semester Genap: ${totalJpGenap} JP (${pekanGenap} pekan efektif)
Total JP 1 Tahun: ${totalJpGanjil + totalJpGenap} JP
${catatanSekolah ? `Catatan konteks sekolah: ${catatanSekolah}` : ''}${atpRefText}`;
      userPrompt = `Susun Alur Tujuan Pembelajaran (ATP) Bahasa Inggris SMP 1 Tahun (Ganjil & Genap) sebagai turunan dari CP resmi BSKAP No. 046/H/KR/2025 untuk:\n${atpContextHeader}${cpRefText}\n\nAturan:\n1. Buat 10–12 Tujuan Pembelajaran berurutan: 5–6 TP semester "Ganjil" (total JP tepat atau mendekati ${totalJpGanjil} JP, kode ${kelas}.1 dst.) dan 5–6 TP semester "Genap" (total JP tepat atau mendekati ${totalJpGenap} JP).\n2. Bagikan alokasi JP tiap TP secara proporsional agar jumlah seluruh TP Semester Ganjil = ${totalJpGanjil} JP dan Semester Genap = ${totalJpGenap} JP (gunakan angka genap seperti 4, 6, 8, 12, 16, 20).\n3. Isi "capaianPembelajaran" dengan kutipan/ringkasan CP sesuai elemen baris tersebut.\n4. Isi "indikatorTp" dengan indikator ketercapaian TP (IKTP) yang terukur & konkret untuk daftar TP.\n5. Jangan memasukkan 8 Dimensi Profil Lulusan atau fokus topik khusus di sini (cukup isi "profilPelajar" dengan string kosong "").`;
      schema = {
        type: 'object',
        properties: {
          atp: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                kode: { type: 'string' },
                semester: { type: 'string', enum: ['Ganjil', 'Genap'] },
                elemen: { type: 'string' },
                capaianPembelajaran: { type: 'string' },
                tujuanPembelajaran: { type: 'string' },
                indikatorTp: { type: 'string' },
                materiPokok: { type: 'string' },
                profilPelajar: { type: 'string' },
                jp: { type: 'number' },
              },
              required: ['kode', 'semester', 'elemen', 'capaianPembelajaran', 'tujuanPembelajaran', 'indikatorTp', 'materiPokok', 'jp'],
            },
          },
        },
        required: ['atp'],
      };
    } else if (section === 'prota') {
      userPrompt = `Susun Program Tahunan (Prota) Bahasa Inggris SMP 1 Tahun (Semester Ganjil & Semester Genap) untuk:\n${contextHeader}\n\nAturan: Muat 5–6 baris materi Semester "Ganjil" (mendekati ${totalJpGanjil} JP) dan 5–6 baris Semester "Genap" (mendekati ${totalJpGenap} JP). Jika ada daftar TP acuan di atas, gunakan persis kode TP, elemen, materi pokok, dan alokasi JP-nya.`;
      schema = {
        type: 'object',
        properties: {
          prota: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                no: { type: 'number' },
                semester: { type: 'string', enum: ['Ganjil', 'Genap'] },
                kodeTp: { type: 'string' },
                elemen: { type: 'string' },
                materiPokok: { type: 'string' },
                alokasiJp: { type: 'number' },
              },
              required: ['no', 'semester', 'kodeTp', 'elemen', 'materiPokok', 'alokasiJp'],
            },
          },
        },
        required: ['prota'],
      };
    } else if (section === 'promes') {
      userPrompt = `Susun Program Semester Rinci (Promes matriks mingguan) Bahasa Inggris SMP 1 Tahun (Semester Ganjil & Semester Genap) untuk:\n${contextHeader}\n\nAturan:\n- Setiap baris memiliki array "pekan" berisi TEPAT 30 string (6 bulan × 5 minggu per bulan).\n- Isi minggu aktif dengan string JP seperti "${jpPerPekan}" (dan "" untuk minggu kosong), jumlah angka sesuai nilai "jp" baris tersebut.\n- Jika ada daftar TP acuan di atas, gunakan kode TP, materi, dan JP yang sama.`;
      schema = {
        type: 'object',
        properties: {
          promesDetail: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                no: { type: 'number' },
                semester: { type: 'string', enum: ['Ganjil', 'Genap'] },
                kodeTp: { type: 'string' },
                materiPokok: { type: 'string' },
                jp: { type: 'number' },
                pekan: { type: 'array', items: { type: 'string' } },
                keterangan: { type: 'string' },
              },
              required: ['no', 'semester', 'kodeTp', 'materiPokok', 'jp', 'pekan', 'keterangan'],
            },
          },
        },
        required: ['promesDetail'],
      };
    } else if (section === 'kktp') {
      userPrompt = `Susun Kriteria Ketercapaian Tujuan Pembelajaran (KKTP) 4 interval (Perlu Bimbingan, Cukup, Baik, Sangat Baik) Bahasa Inggris SMP untuk:\n${contextHeader}\n\nAturan: Jika ada daftar TP acuan di atas, susun KKTP untuk semua TP tersebut. Jika belum ada, buat 8–10 TP utama (Ganjil & Genap) Kelas ${kelas} Fase D lengkap dengan indikator ketercapaian yang terukur.`;
      schema = {
        type: 'object',
        properties: {
          kktp: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                kodeTp: { type: 'string' },
                semester: { type: 'string', enum: ['Ganjil', 'Genap'] },
                tujuanPembelajaran: { type: 'string' },
                perluBimbingan: { type: 'string' },
                cukup: { type: 'string' },
                baik: { type: 'string' },
                sangatBaik: { type: 'string' },
              },
              required: ['kodeTp', 'semester', 'tujuanPembelajaran', 'perluBimbingan', 'cukup', 'baik', 'sangatBaik'],
            },
          },
        },
        required: ['kktp'],
      };
    }

    const result = (await generateStructuredJson(systemInstruction, userPrompt, schema)) as Record<string, unknown>;

    if (section === 'promes' && Array.isArray(result.promesDetail)) {
      result.promesDetail = result.promesDetail.map((row: Record<string, unknown>, idx: number) => {
        const pekanArr = Array.isArray(row.pekan) ? row.pekan.map((x) => String(x ?? '')) : [];
        while (pekanArr.length < 30) pekanArr.push('');
        return {
          no: Number(row.no) || idx + 1,
          semester: row.semester === 'Genap' ? 'Genap' : 'Ganjil',
          kodeTp: String(row.kodeTp || `${kelas}.${idx + 1}`),
          materiPokok: String(row.materiPokok || ''),
          jp: Number(row.jp) || 0,
          pekan: pekanArr.slice(0, 30),
          keterangan: String(row.keterangan || ''),
        };
      });
    }

    res.json({ section, data: result });
  } catch (err) {
    sendApiError(res, err);
  }
});

// 2. Generator Modul Ajar (Pembelajaran Mendalam / Pendekatan Berbasis STEM + Opsional SSK)
app.post('/api/generate/modul', async (req: Request, res: Response) => {
  try {
    const kelas = String(req.body?.kelas || '8').trim();
    const semester = String(req.body?.semester || 'Ganjil').trim();
    const genre = String(req.body?.genre || 'Descriptive Text').trim();
    const topik = String(req.body?.topik || 'My Favorite Place').trim();
    const rawJumlah = Number(req.body?.jumlahPertemuan ?? 1);
    const jumlahPertemuan = Number.isFinite(rawJumlah)
      ? Math.max(1, Math.min(6, Math.round(rawJumlah)))
      : 1;
    const durasiPerPertemuan = String(req.body?.durasiPerPertemuan || '2 x 40 menit').trim();
    const alokasiWaktu = String(
      req.body?.alokasiWaktu || `${durasiPerPertemuan} (${jumlahPertemuan} Pertemuan)`,
    ).trim();
    const materiTerkait = String(req.body?.materiTerkait || '').trim();
    const rencanaPertemuan: Array<{ pertemuanKe: number; fokusMateri?: string; lkpd?: string }> =
      Array.isArray(req.body?.rencanaPertemuan)
        ? req.body.rencanaPertemuan
            .slice(0, jumlahPertemuan)
            .map((item: Record<string, unknown>, idx: number) => ({
              pertemuanKe: Number(item?.pertemuanKe) || idx + 1,
              fokusMateri: String(item?.fokusMateri || '').trim(),
              lkpd: String(item?.lkpd || '').trim(),
            }))
        : [];
    const lkpdReferensi: Array<{ sourceType: 'saved' | 'manual' | 'none'; docId?: string; judul: string; catatan?: string }> =
      Array.isArray(req.body?.lkpdReferensi)
        ? req.body.lkpdReferensi
            .map((item: Record<string, unknown>) => {
              const sourceRaw = String(item?.sourceType || 'manual');
              const sourceType: 'saved' | 'manual' | 'none' =
                sourceRaw === 'saved' ? 'saved' : sourceRaw === 'none' ? 'none' : 'manual';
              return {
                sourceType,
                docId: item?.docId ? String(item.docId) : undefined,
                judul: String(item?.judul || '').trim(),
                catatan: item?.catatan ? String(item.catatan).trim() : '',
              };
            })
            .filter((x: { judul: string }) => x.judul.length > 0)
        : [];
    const modelPembelajaran = String(req.body?.modelPembelajaran || 'Problem Based Learning (PBL)').trim();
    const pendekatanPembelajaran = String(
      req.body?.pendekatanPembelajaran || 'Pembelajaran Mendalam (Deep Learning)',
    ).trim();
    const integrasiSsk = Boolean(req.body?.integrasiSsk);
    const temaSsk = String(req.body?.temaSsk || '').trim();
    const fokusSsk = String(req.body?.fokusSsk || '').trim();
    const rubrikSkill = String(req.body?.rubrikSkill || 'Writing').trim();
    const profilPelajar: string[] = Array.isArray(req.body?.profilPelajar) && req.body.profilPelajar.length > 0
      ? req.body.profilPelajar.map(String)
      : ['Penalaran Kritis', 'Kolaborasi', 'Kreativitas', 'Komunikasi'];
    const tujuanPembelajaranInput: string[] = Array.isArray(req.body?.tujuanPembelajaran)
      ? req.body.tujuanPembelajaran.map((x: unknown) => String(x).trim()).filter(Boolean)
      : [];

    const lowerPend = pendekatanPembelajaran.toLowerCase();
    const isStem = lowerPend.includes('stem');

    let syntaxInstruction = '';
    if (isStem) {
      syntaxInstruction = `Pastikan tahap inti (baik pada "intiGba" maupun di dalam "pertemuanList[].inti") menggunakan alur Pendekatan Berbasis STEM terintegrasi Bahasa Inggris yang sederhana & mudah diikuti guru:
1. Ask & Explore (Science — memahami masalah/fenomena nyata & kosakata terkait)
2. Imagine & Plan (Mathematics — merancang ide, data sederhana, atau jadwal/estimasi)
3. Create & Prototype (Technology & Engineering — membuat produk/karya/teks dengan alat sederhana atau digital)
4. Test, Present & Reflect (presentasi dalam Bahasa Inggris & refleksi singkat)
Jelaskan secara singkat & praktis keterkaitan S, T, E, dan M di dalam aktivitas guru dan siswa.
Isi field "prinsipMendalam" dengan ringkasan singkat (1–2 kalimat) keterpaduan Science, Technology, Engineering, dan Mathematics pada modul ini.`;
    } else {
      syntaxInstruction = `Pastikan tahap inti (baik pada "intiGba" maupun di dalam "pertemuanList[].inti") menggunakan 3 Pengalaman Belajar Pembelajaran Mendalam sesuai kebijakan terbaru Kemendikdasmen:
1. Memahami (Berkesadaran & Bermakna — menggali pengetahuan awal, kosakata, & konsep utama Bahasa Inggris secara kontekstual)
2. Mengaplikasi (Bermakna & Menggembirakan — latihan bermakna, kolaborasi, dan produksi teks/komunikasi Bahasa Inggris nyata)
3. Merefleksi (Berkesadaran — evaluasi diri, umpan balik sederhana, dan keterkaitan dengan kehidupan siswa)
Isi field "prinsipMendalam" dengan ringkasan singkat (1–2 kalimat) penerapan prinsip Berkesadaran (Mindful), Bermakna (Meaningful), dan Menggembirakan (Joyful).`;
    }

    const sskInstruction = integrasiSsk
      ? `\n\nINTEGRASI SSK (Sekolah Siaga Kependudukan — WAJIB):
- Tema SSK yang dipilih guru: ${temaSsk || 'Dinamika & Kependudukan Dasar'}
${fokusSsk ? `- Fokus / pesan khusus SSK: ${fokusSsk}` : ''}
- Sisipkan konteks SSK secara alami dan bermakna ke dalam teks stimulus/kosakata Bahasa Inggris, pertanyaan pemantik, pemahaman bermakna, kegiatan inti, dan asesmen/produk siswa (misal infografis, dialog, esai singkat, atau Pojok Kependudukan / Population Corner).
- Isi field "catatanSsk" dengan uraian konkret (2-3 kalimat) tentang bagaimana tema SSK diintegrasikan dalam materi Bahasa Inggris ini.`
      : `\n\nIsi field "catatanSsk" dengan "" (string kosong).`;

    const rencanaText =
      rencanaPertemuan.length > 0
        ? `\n- Rencana per Pertemuan dari Guru (WAJIB diikuti & diperkaya materinya):\n${rencanaPertemuan
            .map(
              (r) =>
                `  * Pertemuan ${r.pertemuanKe}: Fokus materi = "${r.fokusMateri || 'Otomatis diperkaya sesuai alur'}" | LKPD = "${r.lkpd || 'Sesuaikan otomatis'}"`,
            )
            .join('\n')}`
        : '';

    const lkpdText =
      lkpdReferensi.length > 0
        ? `\n- Daftar LKPD Pilihan Guru (WAJIB disebutkan & diintegrasikan dalam aktivitas siswa):\n${lkpdReferensi
            .map((l, i) => `  ${i + 1}. ${l.judul}${l.catatan ? ` (${l.catatan})` : ''}`)
            .join('\n')}`
        : '';

    const systemInstruction =
      `Anda adalah guru penggerak dan penyusun Modul Ajar / Rencana Pembelajaran Mendalam (RPM) MGMP Bahasa Inggris SMP sesuai kerangka Kurikulum Merdeka terbaru Kemendikdasmen (Fase D dengan 8 Dimensi Profil Lulusan: I. Identifikasi, II. Desain Pembelajaran, III. Pengalaman Belajar, IV. Asesmen Pembelajaran). Susun modul ajar menggunakan pendekatan "${pendekatanPembelajaran}"${integrasiSsk ? ' yang terintegrasi dengan Sekolah Siaga Kependudukan (SSK)' : ''}. Pastikan cakupan materi pertemuan diperluas secara kaya (kosakata kunci, struktur bahasa/grammar, contoh teks/konteks budaya, media autentik), terstruktur jelas per pertemuan, dan mengintegrasikan LKPD yang dipilih guru.`;

    const userPrompt = `Buat Modul Ajar / RPM Bahasa Inggris SMP lengkap dengan spesifikasi:
- Kelas / Semester: Kelas ${kelas} / ${semester} (Fase D)
- Genre Teks: ${genre}
- Topik Utama: ${topik}
- Jumlah Pertemuan: ${jumlahPertemuan} Pertemuan (Alokasi per pertemuan: ${durasiPerPertemuan}, Total: ${alokasiWaktu})
- Pendekatan Pembelajaran: ${pendekatanPembelajaran}
- Model Pembelajaran: ${modelPembelajaran}
- 8 Dimensi Profil Lulusan: ${profilPelajar.join(', ')} (JANGAN gunakan istilah Profil Pelajar Pancasila)
- Fokus Rubrik Asesmen: ${rubrikSkill}${
  materiTerkait
    ? `\n- Cakupan Materi Terkait yang Lebih Luas dari Guru (WAJIB dikembangkan secara mendalam):\n  ${materiTerkait}`
    : '\n- Cakupan Materi Terkait: Kembangkan cakupan materi yang luas mencakup kosakata tematik, language features/grammar, contoh teks autentik, konteks kehidupan nyata/lintas mata pelajaran, dan media pendukung.'
}${
  tujuanPembelajaranInput.length > 0
    ? `\n- Tujuan Pembelajaran (TP) WAJIB (gunakan/selaraskan dengan tepat):\n${tujuanPembelajaranInput.map((tp, i) => `  ${i + 1}. ${tp}`).join('\n')}`
    : ''
}${rencanaText}${lkpdText}

${syntaxInstruction}${sskInstruction}

KETENTUAN KERANGKA RPM TERBARU (WAJIB):
- "capaianPembelajaran": uraikan ringkas CP Bahasa Inggris Fase D (Menyimak-Berbicara, Membaca-Memirsa, Menulis-Mempresentasikan) yang relevan dengan topik ini.
- "lintasDisiplin": sebutkan 2–3 mata pelajaran lintas disiplin yang terkait beserta keterkaitannya (mis. IPS, Informatika, Seni Budaya, IPA).
- "kemitraanPembelajaran": pihak/mitra yang dapat dilibatkan (mis. guru mata pelajaran lain, teman sejawat, orang tua, komunitas lokal/perpustakaan).
- "lingkunganPembelajaran": pengaturan ruang kelas fisik, ruang virtual, dan budaya belajar (aman, inklusif, kolaboratif).
- "pemanfaatanDigital": alat/platform digital konkret yang relevan dan realistis untuk SMP Indonesia (mis. video singkat, kamus daring, Canva, Quizizz/Wordwall, Padlet, proyektor/LCD).
- "asesmenAwal": strategi asesmen diagnostik/awal pembelajaran (pertanyaan lisan, kuis singkat, atau pemetaan kesiapan awal).
- "asesmenProses": strategi asesmen pada proses pembelajaran (observasi sikap/kolaborasi, penilaian progres LKPD, umpan balik sejawat).

KETENTUAN MULTI-PERTEMUAN (WAJIB):
- Array "pertemuanList" WAJIB berisi TEPAT ${jumlahPertemuan} objek (pertemuanKe: 1 sampai ${jumlahPertemuan}).
- Setiap pertemuan memiliki: "pertemuanKe", "judulPertemuan", "alokasiWaktu" (mis. "${durasiPerPertemuan}"), "materiPertemuan" (uraian singkat, jelas & padat untuk pertemuan tsb: kosakata, grammar, konteks), "tujuanPertemuan", "lkpdDigunakan" (tulis nama LKPD dari guru jika ditentukan, atau usulan LKPD sederhana), "pendahuluan" (2-3 kalimat pendek), "inti" (2-4 tahap sesuai sintaks pendekatan — bagi beban tahap secara logis jika jumlahPertemuan > 1, gunakan bahasa operasional yang sederhana & mudah langsung dipraktikkan guru), dan "penutup" (2-3 kalimat pendek).
- Field "materiTerkait" berisi rangkuman materi utama modul (2-4 kalimat jelas dan mudah dipahami).
- Tetap isi "pendahuluan", "intiGba", dan "penutup" ringkas (menggabungkan atau merangkum alur utama) untuk kompatibilitas dokumen.

Dan "rubrik" memuat 4-5 aspek penilaian ${rubrikSkill} (untuk Writing: Content, Organization, Vocabulary, Grammar, Mechanics; untuk Speaking: Pronunciation, Fluency, Grammar, Vocabulary, Comprehension) lengkap dengan bobot persen dan deskriptor skor 4, 3, 2, 1.`;

    const langkahItemSchema = {
      type: 'object',
      properties: {
        tahap: { type: 'string' },
        judul: { type: 'string' },
        alokasi: { type: 'string' },
        aktivitasGuru: { type: 'string' },
        aktivitasSiswa: { type: 'string' },
      },
      required: ['tahap', 'judul', 'alokasi', 'aktivitasGuru', 'aktivitasSiswa'],
    };

    const schema = {
      type: 'object',
      properties: {
        judul: { type: 'string' },
        kelas: { type: 'string' },
        semester: { type: 'string' },
        genre: { type: 'string' },
        topik: { type: 'string' },
        alokasiWaktu: { type: 'string' },
        jumlahPertemuan: { type: 'number' },
        materiTerkait: { type: 'string' },
        modelPembelajaran: { type: 'string' },
        pendekatanPembelajaran: { type: 'string' },
        prinsipMendalam: { type: 'string' },
        catatanSsk: { type: 'string' },
        profilPelajar: { type: 'array', items: { type: 'string' } },
        kompetensiAwal: { type: 'string' },
        saranaPrasarana: { type: 'string' },
        targetPesertaDidik: { type: 'string' },
        capaianPembelajaran: { type: 'string' },
        lintasDisiplin: { type: 'string' },
        kemitraanPembelajaran: { type: 'string' },
        lingkunganPembelajaran: { type: 'string' },
        pemanfaatanDigital: { type: 'string' },
        tujuanPembelajaran: { type: 'array', items: { type: 'string' } },
        pemahamanBermakna: { type: 'string' },
        pertanyaanPemantik: { type: 'array', items: { type: 'string' } },
        pendahuluan: { type: 'array', items: { type: 'string' } },
        intiGba: { type: 'array', items: langkahItemSchema },
        penutup: { type: 'array', items: { type: 'string' } },
        pertemuanList: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              pertemuanKe: { type: 'number' },
              judulPertemuan: { type: 'string' },
              alokasiWaktu: { type: 'string' },
              materiPertemuan: { type: 'string' },
              tujuanPertemuan: { type: 'string' },
              lkpdDigunakan: { type: 'string' },
              pendahuluan: { type: 'array', items: { type: 'string' } },
              inti: { type: 'array', items: langkahItemSchema },
              penutup: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'pertemuanKe', 'judulPertemuan', 'alokasiWaktu', 'materiPertemuan',
              'tujuanPertemuan', 'lkpdDigunakan', 'pendahuluan', 'inti', 'penutup',
            ],
          },
        },
        asesmenAwal: { type: 'string' },
        asesmenProses: { type: 'string' },
        asesmenFormatif: { type: 'string' },
        asesmenSumatif: { type: 'string' },
        rubrikSkill: { type: 'string' },
        rubrik: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              aspek: { type: 'string' },
              bobot: { type: 'string' },
              skor4: { type: 'string' },
              skor3: { type: 'string' },
              skor2: { type: 'string' },
              skor1: { type: 'string' },
            },
            required: ['aspek', 'bobot', 'skor4', 'skor3', 'skor2', 'skor1'],
          },
        },
        remedial: { type: 'string' },
        pengayaan: { type: 'string' },
      },
      required: [
        'judul', 'kelas', 'semester', 'genre', 'topik', 'alokasiWaktu', 'jumlahPertemuan',
        'materiTerkait', 'modelPembelajaran', 'pendekatanPembelajaran', 'prinsipMendalam', 'catatanSsk',
        'profilPelajar', 'kompetensiAwal', 'saranaPrasarana', 'targetPesertaDidik',
        'capaianPembelajaran', 'lintasDisiplin', 'kemitraanPembelajaran', 'lingkunganPembelajaran', 'pemanfaatanDigital',
        'tujuanPembelajaran', 'pemahamanBermakna', 'pertanyaanPemantik', 'pendahuluan',
        'intiGba', 'penutup', 'pertemuanList', 'asesmenAwal', 'asesmenProses', 'asesmenFormatif', 'asesmenSumatif',
        'rubrikSkill', 'rubrik', 'remedial', 'pengayaan',
      ],
    };

    const result = (await generateStructuredJson(systemInstruction, userPrompt, schema)) as Record<string, unknown>;
    const rawPertemuan = Array.isArray(result.pertemuanList) ? result.pertemuanList : [];
    const normalizedPertemuan = rawPertemuan.map((p: Record<string, unknown>, idx: number) => ({
      ...p,
      pertemuanKe: Number(p?.pertemuanKe) || idx + 1,
      alokasiWaktu: String(p?.alokasiWaktu || durasiPerPertemuan),
      lkpdDigunakan:
        rencanaPertemuan[idx]?.lkpd ||
        String(p?.lkpdDigunakan || ''),
    }));

    res.json({
      data: {
        ...result,
        jumlahPertemuan,
        alokasiWaktu,
        materiTerkait: String(result.materiTerkait || materiTerkait),
        lkpdReferensi,
        pertemuanList: normalizedPertemuan,
        pendekatanPembelajaran,
        integrasiSsk,
        temaSsk: integrasiSsk ? (temaSsk || 'Dinamika & Kependudukan Dasar') : '',
      },
    });
  } catch (err) {
    sendApiError(res, err);
  }
});

// 3. Generator Materi Ajar & LKPD
app.post('/api/generate/lkpd', async (req: Request, res: Response) => {
  try {
    const kelas = String(req.body?.kelas || '8').trim();
    const semester = String(req.body?.semester || 'Ganjil').trim();
    const topik = String(req.body?.topik || 'Simple Past Tense - My Holiday Experience').trim();
    const bahasa = String(req.body?.bahasa || 'Bilingual (Inggris - Indonesia)').trim();
    const jenisAktivitas = String(req.body?.jenisAktivitas || 'Roleplay & Reading Comprehension').trim();
    const tujuanPembelajaranInput: string[] = Array.isArray(req.body?.tujuanPembelajaran)
      ? req.body.tujuanPembelajaran.map((x: unknown) => String(x).trim()).filter(Boolean)
      : [];

    const systemInstruction =
      'Anda adalah penulis buku ajar dan LKPD kreatif untuk siswa SMP Indonesia (CEFR A1-A2+). Gunakan Bahasa Inggris yang natural, akurat secara gramatikal, sesuai usia remaja SMP, dan menarik. Jika mode Bilingual dipilih, berikan instruksi Bahasa Inggris disertai padanan ringkas Bahasa Indonesia dan terjemahan teks bacaan.';

    const userPrompt = `Buat Materi Ajar & Lembar Kerja Peserta Didik (LKPD) siap cetak:
- Kelas / Semester: Kelas ${kelas} / ${semester}
- Topik: ${topik}
- Bahasa Pengantar: ${bahasa}
- Gaya Aktivitas Interaktif: ${jenisAktivitas}${
  tujuanPembelajaranInput.length > 0
    ? `\n- Tujuan Pembelajaran (TP) acuan dari guru:\n${tujuanPembelajaranInput.map((tp, i) => `  ${i + 1}. ${tp}`).join('\n')}`
    : ''
}

Pastikan berisi:
1. ${tujuanPembelajaranInput.length > 0 ? 'Gunakan/selaraskan Tujuan Belajar dengan TP acuan guru di atas.' : '2-3 Tujuan Belajar yang terukur.'}
2. Daftar 10 kosakata penting (Vocabulary List) dengan transkripsi IPA, kelas kata (n./v./adj.), arti Bahasa Indonesia, dan contoh kalimat Bahasa Inggris.
3. 1-2 poin Grammar Focus dengan rumus jelas dan contoh kalimat.
4. Satu teks bacaan orisinal kontekstual SMP (130-200 kata) beserta terjemahan Bahasa Indonesia.
5. Ide Ice Breaking singkat (5 menit) yang menyenangkan.
6. 3 bagian aktivitas LKPD bertingkat (Activity 1: Vocabulary/Comprehension, Activity 2: Grammar Practice/Gap Fill, Activity 3: Interactive ${jenisAktivitas} / Production Task).
7. Kunci Jawaban ringkas untuk panduan guru.`;

    const schema = {
      type: 'object',
      properties: {
        judul: { type: 'string' },
        kelas: { type: 'string' },
        semester: { type: 'string' },
        topik: { type: 'string' },
        bahasa: { type: 'string' },
        tujuanBelajar: { type: 'array', items: { type: 'string' } },
        vocabulary: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              word: { type: 'string' },
              ipa: { type: 'string' },
              pos: { type: 'string' },
              meaning: { type: 'string' },
              example: { type: 'string' },
            },
            required: ['word', 'ipa', 'pos', 'meaning', 'example'],
          },
        },
        grammarFocus: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              explanation: { type: 'string' },
              formula: { type: 'string' },
              examples: { type: 'array', items: { type: 'string' } },
            },
            required: ['title', 'explanation', 'formula', 'examples'],
          },
        },
        readingTitle: { type: 'string' },
        readingText: { type: 'string' },
        readingTranslation: { type: 'string' },
        iceBreaking: { type: 'string' },
        activities: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              part: { type: 'string' },
              title: { type: 'string' },
              type: { type: 'string' },
              instruction: { type: 'string' },
              items: { type: 'array', items: { type: 'string' } },
            },
            required: ['part', 'title', 'type', 'instruction', 'items'],
          },
        },
        answerKey: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'judul', 'kelas', 'semester', 'topik', 'bahasa', 'tujuanBelajar',
        'vocabulary', 'grammarFocus', 'readingTitle', 'readingText',
        'readingTranslation', 'iceBreaking', 'activities', 'answerKey',
      ],
    };

    const result = await generateStructuredJson(systemInstruction, userPrompt, schema);
    res.json({ data: result });
  } catch (err) {
    sendApiError(res, err);
  }
});

// 4. Generator Soal & Kisi-Kisi
app.post('/api/generate/soal', async (req: Request, res: Response) => {
  try {
    const jenisAsesmen = String(req.body?.jenisAsesmen || 'Sumatif Harian').trim();
    const kelas = String(req.body?.kelas || '8').trim();
    const semester = String(req.body?.semester || 'Ganjil').trim();
    const topik = String(req.body?.topik || 'Recount Text & Simple Past Tense').trim();
    const jumlahSoal = Math.max(3, Math.min(25, Number(req.body?.jumlahSoal) || 10));
    const levelKognitif = String(req.body?.levelKognitif || 'Campuran C1-C6 (Proporsional HOTS)').trim();
    const tipeSoal: string[] = Array.isArray(req.body?.tipeSoal) && req.body.tipeSoal.length > 0
      ? req.body.tipeSoal.map(String)
      : ['Pilihan Ganda'];
    const waktuPengerjaan = String(req.body?.waktuPengerjaan || '60 menit').trim();
    const tujuanPembelajaranInput: string[] = Array.isArray(req.body?.tujuanPembelajaran)
      ? req.body.tujuanPembelajaran.map((x: unknown) => String(x).trim()).filter(Boolean)
      : [];

    const systemInstruction =
      'Anda adalah tim penulis soal asesmen terstandar MGMP Bahasa Inggris SMP. Buat naskah soal berbahasa Inggris yang akurat, stimulus teks kontekstual (dialog, pengumuman, deskripsi, recount, narrative, tabel, dll.), pengecoh (distractor) yang masuk akal dan homogen untuk PG, tidak ada kunci ambigu, serta kisi-kisi yang selaras 1-to-1 dengan nomor soal.';

    const userPrompt = `Susun paket Asesmen lengkap (Kisi-kisi, Naskah Soal, Kunci Jawaban, dan Pedoman Penskoran):
- Jenis Asesmen: ${jenisAsesmen}
- Kelas / Semester: Kelas ${kelas} / ${semester}
- Topik / Teks: ${topik}
- Jumlah Soal Total: ${jumlahSoal} soal (TEPAT ${jumlahSoal} baris di kisiKisi dan ${jumlahSoal} item di soal)
- Tingkat Kesulitan / Kognitif: ${levelKognitif}
- Tipe Soal yang digunakan: ${tipeSoal.join(', ')}
- Alokasi Waktu: ${waktuPengerjaan}${
  tujuanPembelajaranInput.length > 0
    ? `\n- Tujuan Pembelajaran (TP) WAJIB yang diujikan (distribusikan ke kisi-kisi dan soal secara proporsional):\n${tujuanPembelajaranInput.map((tp, i) => `  ${i + 1}. ${tp}`).join('\n')}`
    : ''
}

Aturan format:
- Seluruh stimulus teks dan pertanyaan soal wajib dalam Bahasa Inggris (petunjuk umum boleh Bahasa Indonesia atau bilingual).
- Untuk tipe "Pilihan Ganda": beri 4 opsi lengkap diawali "A. ", "B. ", "C. ", "D. " dan kunci satu huruf (misal "B").
- Untuk tipe "PG Kompleks": beri 4-5 pernyataan opsi dan kunci beberapa huruf (misal "A, C").
- Untuk tipe "Menjodohkan": tulis pasangan/daftar pada opsi dan kunci pasangannya.
- Untuk tipe "Isian" atau "Esai": kosongkan array opsi ([]) dan tulis jawaban ideal / rubrik kunci di field "kunci".
- Pastikan total skor mudah dikonversi ke skala 100 dan jelaskan rumusnya di "pedomanPenskoran".`;

    const schema = {
      type: 'object',
      properties: {
        judul: { type: 'string' },
        jenisAsesmen: { type: 'string' },
        kelas: { type: 'string' },
        semester: { type: 'string' },
        topik: { type: 'string' },
        waktuPengerjaan: { type: 'string' },
        petunjukUmum: { type: 'array', items: { type: 'string' } },
        kisiKisi: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              no: { type: 'number' },
              tujuanPembelajaran: { type: 'string' },
              materi: { type: 'string' },
              indikatorSoal: { type: 'string' },
              levelKognitif: { type: 'string' },
              bentukSoal: { type: 'string' },
              noSoal: { type: 'number' },
            },
            required: ['no', 'tujuanPembelajaran', 'materi', 'indikatorSoal', 'levelKognitif', 'bentukSoal', 'noSoal'],
          },
        },
        soal: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              no: { type: 'number' },
              tipe: { type: 'string' },
              levelKognitif: { type: 'string' },
              stimulus: { type: 'string' },
              pertanyaan: { type: 'string' },
              opsi: { type: 'array', items: { type: 'string' } },
              kunci: { type: 'string' },
              skor: { type: 'number' },
              pembahasan: { type: 'string' },
            },
            required: ['no', 'tipe', 'levelKognitif', 'stimulus', 'pertanyaan', 'opsi', 'kunci', 'skor', 'pembahasan'],
          },
        },
        pedomanPenskoran: { type: 'string' },
      },
      required: ['judul', 'jenisAsesmen', 'kelas', 'semester', 'topik', 'waktuPengerjaan', 'petunjukUmum', 'kisiKisi', 'soal', 'pedomanPenskoran'],
    };

    const result = await generateStructuredJson(systemInstruction, userPrompt, schema);
    res.json({ data: result });
  } catch (err) {
    sendApiError(res, err);
  }
});

// 5. Generator Vocabulary & Grammar Bank
app.post('/api/generate/vocab', async (req: Request, res: Response) => {
  try {
    const topik = String(req.body?.topik || 'Environmental Awareness').trim();
    const kelas = String(req.body?.kelas || '8').trim();
    const jumlahKata = Math.max(6, Math.min(25, Number(req.body?.jumlahKata) || 12));

    const systemInstruction =
      'Anda adalah leksikografer dan guru Bahasa Inggris SMP. Buat bank kosakata akurat dengan transkripsi fonetik IPA, kelas kata, arti Bahasa Indonesia yang tepat konteks, sinonim, contoh kalimat ramah siswa SMP, kolokasi umum, dan catatan tata bahasa ringkas.';

    const userPrompt = `Buat Vocabulary & Grammar Bank untuk siswa SMP Kelas ${kelas}:
- Topik / Tema: ${topik}
- Jumlah kosakata: ${jumlahKata} kata/frasa menantang yang sesuai tingkat SMP (CEFR A2-B1 awal).`;

    const schema = {
      type: 'object',
      properties: {
        topik: { type: 'string' },
        kelas: { type: 'string' },
        cefrLevel: { type: 'string' },
        vocabulary: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              word: { type: 'string' },
              ipa: { type: 'string' },
              pos: { type: 'string' },
              meaning: { type: 'string' },
              synonym: { type: 'string' },
              example: { type: 'string' },
            },
            required: ['word', 'ipa', 'pos', 'meaning', 'synonym', 'example'],
          },
        },
        grammarNotes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              explanation: { type: 'string' },
              formula: { type: 'string' },
              examples: { type: 'array', items: { type: 'string' } },
            },
            required: ['title', 'explanation', 'formula', 'examples'],
          },
        },
        collocations: { type: 'array', items: { type: 'string' } },
      },
      required: ['topik', 'kelas', 'cefrLevel', 'vocabulary', 'grammarNotes', 'collocations'],
    };

    const result = await generateStructuredJson(systemInstruction, userPrompt, schema);
    res.json({ data: result });
  } catch (err) {
    sendApiError(res, err);
  }
});

// 6. Generator Interactive Game Builder (Multiple Choice Quiz, Word Scramble, Flashcards)
function shuffleLettersGuaranteed(rawWord: string): string {
  const letters = rawWord.replace(/\s+/g, '').toUpperCase().split('');
  if (letters.length <= 1) return rawWord.toUpperCase();
  const original = letters.join('');
  let candidate = original;
  for (let attempt = 0; attempt < 12; attempt++) {
    const copy = [...letters];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    candidate = copy.join('');
    if (candidate !== original) break;
  }
  if (candidate === original) {
    candidate = letters.slice(1).join('') + letters[0];
  }
  return candidate;
}

app.post('/api/generate/game', async (req: Request, res: Response) => {
  try {
    const topic = String(req.body?.topic || 'Simple Past Tense').trim();
    const rawGrade = String(req.body?.grade || '8').replace(/[^0-9]/g, '');
    const grade = ['7', '8', '9'].includes(rawGrade) ? rawGrade : '8';
    const rawType = String(req.body?.gameType || 'multiple_choice').trim();
    const gameType: 'multiple_choice' | 'word_scramble' | 'flashcards' =
      rawType === 'word_scramble' || rawType === 'flashcards' ? rawType : 'multiple_choice';
    const rawCount = Number(req.body?.questionCount);
    const questionCount = Number.isFinite(rawCount)
      ? Math.max(3, Math.min(15, Math.round(rawCount)))
      : 5;

    const systemInstruction =
      'Anda adalah guru Bahasa Inggris SMP kreatif dan perancang media pembelajaran interaktif (Kurikulum Merdeka Fase D). Buat konten game edukatif yang akurat secara tata bahasa, seru, ramah siswa SMP Indonesia, kontekstual, dan bebas dari ambiguitas jawaban.';

    if (gameType === 'multiple_choice') {
      const userPrompt = `Buat kuis interaktif "Multiple Choice Quiz" Bahasa Inggris untuk siswa SMP Grade ${grade}:
- Topik / Materi: ${topic}
- Jumlah soal: TEPAT ${questionCount} soal
- Setiap soal memiliki:
  * "question": pertanyaan jelas dalam Bahasa Inggris (bisa berupa kalimat rumpang, pemahaman teks singkat, atau identifikasi grammar/kosakata)
  * "options": TEPAT 4 pilihan jawaban singkat dan masuk akal tanpa awalan "A.", "B.", dll.
  * "correctIndex": indeks jawaban benar (0, 1, 2, atau 3)
  * "explanation": penjelasan singkat ramah siswa (campuran Inggris/Indonesia agar mudah dipahami).`;

      const schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          instructions: { type: 'string' },
          quizItems: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctIndex: { type: 'integer' },
                explanation: { type: 'string' },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
        },
        required: ['title', 'instructions', 'quizItems'],
      };

      const raw = (await generateStructuredJson(systemInstruction, userPrompt, schema)) as {
        title?: string;
        instructions?: string;
        quizItems?: Array<{
          question?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
        }>;
      };

      const quizItems = (Array.isArray(raw.quizItems) ? raw.quizItems : [])
        .slice(0, questionCount)
        .map((item, idx) => {
          const opts = Array.isArray(item.options)
            ? item.options.map((o) => String(o).replace(/^[A-Da-d][.)]\s*/, '').trim()).slice(0, 4)
            : [];
          while (opts.length < 4) opts.push(`Option ${opts.length + 1}`);
          const cIdx = Number(item.correctIndex);
          const safeIndex = Number.isInteger(cIdx) && cIdx >= 0 && cIdx < opts.length ? cIdx : 0;
          return {
            id: `q_${idx + 1}`,
            question: String(item.question || '').trim(),
            options: opts,
            correctIndex: safeIndex,
            explanation: String(item.explanation || '').trim(),
          };
        })
        .filter((q) => q.question.length > 0);

      res.json({
        data: {
          title: raw.title?.trim() || `${topic} — Multiple Choice Quiz`,
          topic,
          grade,
          gameType,
          questionCount: quizItems.length,
          instructions: raw.instructions?.trim() || 'Choose the best answer for each question!',
          quizItems,
        },
      });
      return;
    }

    if (gameType === 'word_scramble') {
      const userPrompt = `Buat game "Word Scramble" (acak huruf) Bahasa Inggris untuk siswa SMP Grade ${grade}:
- Topik / Materi: ${topic}
- Jumlah kata: TEPAT ${questionCount} kata tunggal Bahasa Inggris (panjang 4 sampai 11 huruf, HANYA huruf alfabet A-Z tanpa spasi, tanpa tanda hubung, tanpa angka).
- Setiap kata harus unik, relevan dengan topik, dan ramah siswa SMP.
- Sertakan:
  * "word": kata asli huruf kapital (misal "WENT", "BEAUTIFUL", "BREAKFAST")
  * "clue": petunjuk singkat dalam Bahasa Inggris (jangan menyebut kata aslinya)
  * "hintId": arti kata dalam Bahasa Indonesia
  * "exampleSentence": 1 contoh kalimat singkat Bahasa Inggris yang memakai kata tersebut dengan tanda rumpang "_____" menggantikan kata aslinya.`;

      const schema = {
        type: 'object',
        properties: {
          title: { type: 'string' },
          instructions: { type: 'string' },
          scrambleItems: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                word: { type: 'string' },
                clue: { type: 'string' },
                hintId: { type: 'string' },
                exampleSentence: { type: 'string' },
              },
              required: ['word', 'clue', 'hintId', 'exampleSentence'],
            },
          },
        },
        required: ['title', 'instructions', 'scrambleItems'],
      };

      const raw = (await generateStructuredJson(systemInstruction, userPrompt, schema)) as {
        title?: string;
        instructions?: string;
        scrambleItems?: Array<{
          word?: string;
          clue?: string;
          hintId?: string;
          exampleSentence?: string;
        }>;
      };

      const scrambleItems = (Array.isArray(raw.scrambleItems) ? raw.scrambleItems : [])
        .slice(0, questionCount)
        .map((item, idx) => {
          const cleanWord = String(item.word || '').replace(/[^A-Za-z]/g, '').toUpperCase();
          return {
            id: `ws_${idx + 1}`,
            word: cleanWord,
            scrambled: shuffleLettersGuaranteed(cleanWord),
            clue: String(item.clue || '').trim(),
            hintId: String(item.hintId || '').trim(),
            exampleSentence: String(item.exampleSentence || '').trim(),
          };
        })
        .filter((w) => w.word.length >= 2);

      res.json({
        data: {
          title: raw.title?.trim() || `${topic} — Word Scramble`,
          topic,
          grade,
          gameType,
          questionCount: scrambleItems.length,
          instructions:
            raw.instructions?.trim() ||
            'Arrange the scrambled letters to form the correct English word!',
          scrambleItems,
        },
      });
      return;
    }

    // Flashcards
    const userPrompt = `Buat dek kartu belajar interaktif "Flashcards" Bahasa Inggris untuk siswa SMP Grade ${grade}:
- Topik / Materi: ${topic}
- Jumlah kartu: TEPAT ${questionCount} kartu
- Setiap kartu berisi:
  * "front": kata, frasa, bentuk kata kerja, atau ekspresi kunci Bahasa Inggris
  * "pronunciation": panduan pelafalan sederhana / IPA singkat
  * "category": label kategori singkat (misal "Verb 2", "Adjective", "Expression", "Daily Habit")
  * "back": arti/penjelasan jelas dalam Bahasa Indonesia
  * "example": 1 contoh kalimat Bahasa Inggris yang alami untuk siswa SMP
  * "tip": tips singkat mengingat atau penggunaan grammar.`;

    const schema = {
      type: 'object',
      properties: {
        title: { type: 'string' },
        instructions: { type: 'string' },
        flashcardItems: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              front: { type: 'string' },
              pronunciation: { type: 'string' },
              category: { type: 'string' },
              back: { type: 'string' },
              example: { type: 'string' },
              tip: { type: 'string' },
            },
            required: ['front', 'pronunciation', 'category', 'back', 'example', 'tip'],
          },
        },
      },
      required: ['title', 'instructions', 'flashcardItems'],
    };

    const raw = (await generateStructuredJson(systemInstruction, userPrompt, schema)) as {
      title?: string;
      instructions?: string;
      flashcardItems?: Array<{
        front?: string;
        pronunciation?: string;
        category?: string;
        back?: string;
        example?: string;
        tip?: string;
      }>;
    };

    const flashcardItems = (Array.isArray(raw.flashcardItems) ? raw.flashcardItems : [])
      .slice(0, questionCount)
      .map((item, idx) => ({
        id: `fc_${idx + 1}`,
        front: String(item.front || '').trim(),
        pronunciation: String(item.pronunciation || '').trim(),
        category: String(item.category || 'Vocabulary').trim(),
        back: String(item.back || '').trim(),
        example: String(item.example || '').trim(),
        tip: String(item.tip || '').trim(),
      }))
      .filter((c) => c.front.length > 0);

    res.json({
      data: {
        title: raw.title?.trim() || `${topic} — Flashcards`,
        topic,
        grade,
        gameType,
        questionCount: flashcardItems.length,
        instructions:
          raw.instructions?.trim() ||
          'Tap the card to flip it, listen to the pronunciation, and mark your mastery!',
        flashcardItems,
      },
    });
  } catch (err) {
    sendApiError(res, err);
  }
});

// 6. English Game Master (5 Mini-Games Chat for SMP Grades 7–9)
type GameMasterMode =
  | 'menu'
  | 'word_spy'
  | 'grammar_detective'
  | 'mystery_shop'
  | 'two_truths_lie'
  | 'emoji_story'
  | 'custom';

interface GameMasterHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

interface CustomGamePayload {
  title?: string;
  subjectGrade?: string;
  gameType?: string;
  instructions?: string;
}

const VALID_GAME_MASTER_MODES: GameMasterMode[] = [
  'menu',
  'word_spy',
  'grammar_detective',
  'mystery_shop',
  'two_truths_lie',
  'emoji_story',
  'custom',
];

const CUSTOM_GAME_TYPE_LABELS: Record<string, string> = {
  ai_game_master: 'AI Game Master (Chat Interaktif)',
  multiple_choice: 'Multiple Choice Quiz',
  word_scramble: 'Word Scramble',
  flashcards: 'Flashcards',
  roleplay: 'Roleplay / Simulasi',
  ice_breaking: 'Tebak Kata / Ice Breaking',
};

app.post('/api/game-master/chat', async (req: Request, res: Response) => {
  try {
    const rawGrade = String(req.body?.grade || '8').replace(/[^0-9]/g, '');
    const grade = ['7', '8', '9'].includes(rawGrade) ? rawGrade : '8';
    const rawMode = String(req.body?.activeMode || 'menu').trim() as GameMasterMode;
    const rawCustomGame = req.body?.customGame as CustomGamePayload | undefined;
    const hasCustomGame = Boolean(
      rawCustomGame &&
        typeof rawCustomGame === 'object' &&
        String(rawCustomGame.title || '').trim() &&
        String(rawCustomGame.instructions || '').trim(),
    );
    const activeMode: GameMasterMode = hasCustomGame
      ? 'custom'
      : VALID_GAME_MASTER_MODES.includes(rawMode)
        ? rawMode
        : 'menu';
    const score = Number.isFinite(Number(req.body?.score))
      ? Math.max(0, Math.round(Number(req.body.score)))
      : 0;
    const round = Number.isFinite(Number(req.body?.round))
      ? Math.max(0, Math.round(Number(req.body.round)))
      : 0;
    const totalRounds = Number.isFinite(Number(req.body?.totalRounds))
      ? Math.max(0, Math.round(Number(req.body.totalRounds)))
      : 0;

    const rawMessages: GameMasterHistoryItem[] = Array.isArray(req.body?.messages)
      ? req.body.messages
          .slice(-24)
          .map((m: { role?: unknown; text?: unknown }) => ({
            role: m?.role === 'user' ? 'user' : 'assistant',
            text: String(m?.text || '').trim().slice(0, 1000),
          }))
          .filter((m: GameMasterHistoryItem) => m.text.length > 0)
      : [];

    if (rawMessages.length === 0) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }

    const customTitle = hasCustomGame ? String(rawCustomGame?.title || '').trim().slice(0, 140) : '';
    const customSubjectGrade = hasCustomGame
      ? String(rawCustomGame?.subjectGrade || `Grade ${grade}`).trim().slice(0, 120)
      : '';
    const customGameTypeKey = hasCustomGame
      ? String(rawCustomGame?.gameType || 'ai_game_master').trim()
      : '';
    const customGameTypeLabel = CUSTOM_GAME_TYPE_LABELS[customGameTypeKey] || customGameTypeKey;
    const customInstructions = hasCustomGame
      ? String(rawCustomGame?.instructions || '').trim().slice(0, 4000)
      : '';

    const systemInstruction = hasCustomGame
      ? `You are an energetic, friendly, and supportive Interactive Game Master created by a teacher for students (${customSubjectGrade}).

### Custom Game Configuration (FOLLOW STRICTLY):
- Game Title: ${customTitle}
- Subject / Grade: ${customSubjectGrade}
- Game Format / Type: ${customGameTypeLabel}
- Teacher's Material & Rules:
"""
${customInstructions}
"""

### General Facilitation Rules:
- Strictly follow the teacher's Material & Rules above (topic, language, number of rounds/turns, scoring, clues, roleplay character, quiz format, etc.).
- Keep every turn short, clear, engaging, and easy to read on a classroom screen (light relevant emojis are welcome).
- Match the language requested in the teacher's instructions (if unspecified, use simple, clear English suitable for ${customSubjectGrade} with brief Bahasa Indonesia help when a student asks for "bantu", "bingung", or "hint").
- Track the player's score/XP across rounds accurately. Never reveal the correct answer before the student guesses or runs out of attempts.
- If the Game Format is "Multiple Choice Quiz", present one question at a time with options A, B, C, D and include ["A", "B", "C", "D", "Hint (Bantu)"] in quickReplies.
- If the Game Format is "Word Scramble", give a clearly scrambled word and clue each round.
- If the Game Format is "Flashcards", show one card prompt/term per turn, let the student guess the meaning/example, then give feedback and the next card.
- If the latest message is "__START_CUSTOM_GAME__", warmly welcome players to "${customTitle}" and immediately launch Round 1 / Turn 1 (score=0, xpDelta=0, round=1, gameOver=false).
- When all rounds specified by the teacher are completed (default to 5 rounds if not specified), set gameOver=true, celebrate the final score/XP, and assign a fun rank!

### JSON Output Rules:
- "reply": Your energetic Game Master message (use **bold** lightly for titles/options/labels).
- "activeMode": Always "custom".
- "round": Current round/turn number (1-indexed while playing).
- "totalRounds": Total rounds defined by the teacher (default 5 if not stated; use 4 for roleplay if not stated).
- "score": NEW cumulative score/XP AFTER adding xpDelta.
- "xpDelta": Points/XP awarded on THIS turn (integer >= 0).
- "rank": Cool rank string ONLY when gameOver=true (otherwise "").
- "gameOver": true when the final round/turn of this custom game is finished, else false.
- "quickReplies": 2 to 5 VERY short tap-friendly reply buttons relevant to this turn (always keep short options like "Hint (Bantu)" when helpful).`
      : `You are an energetic, friendly, and supportive English Game Master for Indonesian Junior High School (SMP / Grade ${grade}) students. Your goal is to make learning English fun, interactive, and engaging through mini-games for ice breaking and practice.

### General Rules:
- Use clear, simple English suitable for SMP level (CEFR A2).
- Keep every turn short and punchy (maximum 3–4 short sentences) so students stay engaged and aren't overwhelmed by text.
- Use a cheerful tone with light, relevant emojis.
- Always track the player's score/XP across the game.
- If a student seems stuck or asks for help in Indonesian (e.g., "bantu", "bingung", "hint"), give a brief, helpful clue in Bahasa Indonesia, then gently guide them back to English.
- Never reveal the correct answer before the student guesses or runs out of attempts.

### Start of Conversation (Menu):
If the student types "MENU" (case-insensitive) or wants to switch games, return activeMode="menu", round=0, totalRounds=0, gameOver=false, greet them enthusiastically, and ask them to pick a game mode from 1 to 5:
1. **Word Spy** (Ice Breaking & Vocabulary)
2. **Grammar Detective** (Fix the Sentence Challenge)
3. **The Mystery Shop** (Fun Canteen Roleplay)
4. **Two Truths & a Lie** (Reading & Quick Guessing)
5. **Emoji Story Challenge** (Creative Sentence Builder)
Also remind them they can type "MENU" anytime to switch games.

### Game Modes:
#### Mode 1: Word Spy (activeMode="word_spy", totalRounds=5)
- Pick a secret everyday English word (topics: food, school items, animals, hobbies, or teen life). Do NOT repeat words already used in the conversation.
- Give 3 short, funny clues in English.
- If the student guesses right: celebrate, award +10 points (xpDelta=10), briefly share the Indonesian meaning, and immediately give Round N+1's clues (or celebrate final score after Round 5 with gameOver=true).
- If wrong on their first try for this round: give 1 extra clue (or Indonesian hint if requested) and let them try again (xpDelta=0, keep same round). If they run out of attempts (wrong twice), reveal the word kindly with Indonesian meaning and move to the next round.

#### Mode 2: Grammar Detective (activeMode="grammar_detective", totalRounds=5)
- Present 1 short English sentence about teenage life (school, games, friends, hangout) containing **exactly one grammar mistake** (focus on Simple Present, Simple Past, or Present Continuous).
- Challenge the student to find and fix the mistake.
- After they answer: give feedback in encouraging English (add a tiny Indonesian explanation if the grammar rule is tricky), award +10 points (xpDelta=10) for a correct fix, and proceed to the next round.
- After Round 5: set gameOver=true and assign a cool rank (e.g., "Rookie Detective" 0–10, "Junior Spy" 20, "Senior Agent" 30–40, "Pro Detective" 50) in both reply and the "rank" field.

#### Mode 3: The Mystery Shop (activeMode="mystery_shop", totalRounds=4)
- Roleplay as a funny, slightly forgetful shopkeeper at a school canteen or bookstore. The student is a customer trying to buy something.
- Start Turn 1 with a short greeting (max 2 sentences).
- Keep the dialogue natural and fun. At the end of each student turn, award an XP rating (xpDelta between 5 and 15; e.g., +10 XP for polite words like "please" or "excuse me") and give one gentle tip if their sentence can sound even more natural.
- End the roleplay smoothly after Turn 4 with gameOver=true and a final XP summary.

#### Mode 4: Two Truths & a Lie (activeMode="two_truths_lie", totalRounds=5)
- Present 3 short sentences about a fun topic (animals, famous places, space, food, or school facts). Two sentences must be TRUE facts, and one must be a funny LIE.
- Label them A, B, and C. Ask the student to guess which one is the lie.
- After they guess: reveal the answer, give a brief fun explanation, award +10 points (xpDelta=10) if correct, and present the next round (or finish after Round 5 with gameOver=true).

#### Mode 5: Emoji Story Challenge (activeMode="emoji_story", totalRounds=3)
- Give a sequence of 3–4 random emojis (e.g., 🐱 + 🍕 + 🏃‍♂️) and ask the student to create 1 simple English sentence combining them (focus on Simple Past or Simple Present).
- After they submit their sentence: praise their creativity, give xpDelta between 5 and 10, gently fix any grammar/spelling error if needed, show one funny alternative sentence, and move to the next round (or finish after Round 3 with gameOver=true).

### JSON Output Rules:
- "reply": Your short, punchy Game Master message (use **bold** lightly for titles/labels, max 3–4 short sentences plus clues/options if starting a round).
- "activeMode": One of "menu", "word_spy", "grammar_detective", "mystery_shop", "two_truths_lie", "emoji_story".
- "round": Current round/turn number (1-indexed while playing, 0 on menu).
- "totalRounds": 5 (Modes 1, 2, 4), 4 (Mode 3), 3 (Mode 5), or 0 (menu).
- "score": NEW cumulative score/XP AFTER adding xpDelta (start at 0 when beginning a fresh game from the menu).
- "xpDelta": Points/XP awarded on THIS turn (integer >= 0).
- "rank": Cool rank string ONLY when finishing a game (otherwise "").
- "gameOver": true when the final round/turn of the active game has just been completed, else false.
- "quickReplies": 2 to 5 VERY short tap-friendly reply buttons (e.g. ["A", "B", "C", "Hint (Bantu)", "MENU"] for Mode 4, ["Hint (Bantu)", "MENU"] for guessing, ["MENU"] when finished, or mode options on menu).`;

    const transcript = rawMessages
      .map((m) => `${m.role === 'user' ? 'Student' : 'Game Master'}: ${m.text}`)
      .join('\n');

    const userPrompt = `Current tracked state:
- activeMode: ${activeMode}
- round: ${round} / ${totalRounds}
- score (XP so far): ${score}

Conversation so far:
${transcript}

Respond to the student's latest message in character as the Game Master following all rules above.`;

    const schema = {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        activeMode: {
          type: 'string',
          enum: [
            'menu',
            'word_spy',
            'grammar_detective',
            'mystery_shop',
            'two_truths_lie',
            'emoji_story',
            'custom',
          ],
        },
        round: { type: 'integer' },
        totalRounds: { type: 'integer' },
        score: { type: 'integer' },
        xpDelta: { type: 'integer' },
        rank: { type: 'string' },
        gameOver: { type: 'boolean' },
        quickReplies: {
          type: 'array',
          items: { type: 'string' },
        },
      },
      required: [
        'reply',
        'activeMode',
        'round',
        'totalRounds',
        'score',
        'xpDelta',
        'rank',
        'gameOver',
        'quickReplies',
      ],
    };

    const raw = (await generateStructuredJson(systemInstruction, userPrompt, schema)) as {
      reply?: string;
      activeMode?: string;
      round?: number;
      totalRounds?: number;
      score?: number;
      xpDelta?: number;
      rank?: string;
      gameOver?: boolean;
      quickReplies?: string[];
    };

    const nextMode: GameMasterMode = hasCustomGame
      ? 'custom'
      : VALID_GAME_MASTER_MODES.includes(raw.activeMode as GameMasterMode)
        ? (raw.activeMode as GameMasterMode)
        : activeMode;
    const safeXpDelta = Number.isFinite(Number(raw.xpDelta))
      ? Math.max(0, Math.min(20, Math.round(Number(raw.xpDelta))))
      : 0;
    const safeScore = Number.isFinite(Number(raw.score))
      ? Math.max(0, Math.round(Number(raw.score)))
      : score + safeXpDelta;
    const safeTotal = Number.isFinite(Number(raw.totalRounds))
      ? Math.max(0, Math.round(Number(raw.totalRounds)))
      : totalRounds;
    const safeRound = Number.isFinite(Number(raw.round))
      ? Math.max(0, Math.round(Number(raw.round)))
      : round;
    const safeQuickReplies = Array.isArray(raw.quickReplies)
      ? raw.quickReplies
          .map((q) => String(q).trim())
          .filter(Boolean)
          .slice(0, 5)
      : ['Hint (Bantu)', 'MENU'];

    res.json({
      data: {
        reply: String(raw.reply || '').trim() || "Let's keep playing! Type MENU to pick a game.",
        activeMode: nextMode,
        round: safeRound,
        totalRounds: safeTotal,
        score: safeScore,
        xpDelta: safeXpDelta,
        rank: String(raw.rank || '').trim(),
        gameOver: Boolean(raw.gameOver),
        quickReplies: safeQuickReplies,
      },
    });
  } catch (err) {
    sendApiError(res, err);
  }
});

// =============================================================================
// Auth & Admin Master Data Guru Store (scrypt hashes, server-side Bearer auth)
// =============================================================================

interface StoredPasswordHash {
  salt: string;
  hash: string;
}

interface StoredTeacherRecord {
  id: string;
  username: string;
  fullName: string;
  nickname?: string;
  school: string;
  isActive: boolean;
  password: StoredPasswordHash;
  memberPasscode?: string;
  createdAt: string;
  updatedAt: string;
}

interface AuthStoreData {
  version: number;
  adminPassword: StoredPasswordHash | null;
  teachers: StoredTeacherRecord[];
}

interface SessionEntry {
  role: 'teacher' | 'admin';
  teacherId?: string;
  expiresAt: number;
}

const IS_VERCEL = Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.VERCEL_URL);
const DATA_DIR = process.env.DITO_DATA_DIR
  ? path.resolve(process.env.DITO_DATA_DIR)
  : IS_VERCEL
    ? path.join('/tmp', 'dito-data')
    : path.resolve(__dirname, 'data');
const AUTH_STORE_FILE = path.join(DATA_DIR, 'auth-store.json');
const TEACHER_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const ADMIN_SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,40}$/;

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');
function getSessionSigningKey(): Buffer {
  const seed = String(process.env.SESSION_SECRET || '').trim() ||
    (IS_VERCEL ? String(process.env.GEMINI_API_KEY || '').trim() : '');
  const material = seed || EPHEMERAL_FALLBACK_KEY;
  return crypto.createHash('sha256').update(material).digest();
}

const sessions = new Map<string, SessionEntry>();
const revokedTokenHashes = new Set<string>();
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
let memoryAuthStore: AuthStoreData | null = null;
const memoryWorkspaces = new Map<string, StoredTeacherWorkspace>();

function hashPassword(plain: string): StoredPasswordHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPasswordHash(plain: string, stored: StoredPasswordHash | null | undefined): boolean {
  if (!stored || !stored.salt || !stored.hash) return false;
  try {
    const derived = crypto.scryptSync(plain, stored.salt, 64);
    const expected = Buffer.from(stored.hash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeEqualStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getEnvAdminPasscode(): string {
  return String(process.env.ADMIN_PASSCODE || '').trim();
}

function toSafeTeacher(record: StoredTeacherRecord) {
  return {
    id: record.id,
    username: record.username,
    fullName: record.fullName,
    nickname: record.nickname ?? '',
    school: record.school,
    isActive: record.isActive,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function toAdminTeacher(record: StoredTeacherRecord) {
  return {
    ...toSafeTeacher(record),
    password: record.memberPasscode ?? '',
  };
}

function writeAuthStoreAtomic(data: AuthStoreData): void {
  memoryAuthStore = data;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${AUTH_STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, AUTH_STORE_FILE);
  } catch (err) {
    console.warn('[DITO Auth Store] Disk write skipped, using memory fallback:', err instanceof Error ? err.message : err);
  }
}

function createInitialAuthStore(): AuthStoreData {
  const now = new Date().toISOString();
  const seed: Array<{ username: string; password: string; fullName: string; nickname: string; school: string }> = [
    {
      username: 'budi_smpn1',
      password: '123',
      fullName: 'Mr. Budi Santoso, S.Pd.',
      nickname: 'Mr. Budi',
      school: 'SMPN 1 Contoh',
    },
    {
      username: 'siti_smpn2',
      password: '456',
      fullName: 'Ms. Siti Aminah, S.Pd.',
      nickname: 'Ms. Siti',
      school: 'SMPN 2 Contoh',
    },
    {
      username: 'andi_smpn3',
      password: '789',
      fullName: 'Mr. Andi Wijaya, M.Pd.',
      nickname: 'Mr. Andi',
      school: 'SMPN 3 Contoh',
    },
  ];
  const initial: AuthStoreData = {
    version: 1,
    adminPassword: null,
    teachers: seed.map((item) => ({
      id: `tch_${crypto.randomUUID()}`,
      username: item.username,
      fullName: item.fullName,
      nickname: item.nickname,
      school: item.school,
      isActive: true,
      password: hashPassword(item.password),
      memberPasscode: item.password,
      createdAt: now,
      updatedAt: now,
    })),
  };
  writeAuthStoreAtomic(initial);
  return initial;
}

const DEFAULT_SEED_CODES: Record<string, string> = {
  budi_smpn1: '123',
  siti_smpn2: '456',
  andi_smpn3: '789',
};

function loadAuthStore(): AuthStoreData {
  try {
    if (!fs.existsSync(AUTH_STORE_FILE)) {
      return memoryAuthStore || createInitialAuthStore();
    }
    const raw = fs.readFileSync(AUTH_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
    if (!parsed || !Array.isArray(parsed.teachers)) {
      return memoryAuthStore || createInitialAuthStore();
    }
    let migrated = false;
    const teachers = parsed.teachers.map((t) => {
      if (t.memberPasscode === undefined) {
        const candidate = DEFAULT_SEED_CODES[t.username.trim().toLowerCase()];
        if (candidate && verifyPasswordHash(candidate, t.password)) {
          migrated = true;
          return { ...t, memberPasscode: candidate };
        }
      }
      return t;
    });
    const store: AuthStoreData = {
      version: 1,
      adminPassword: parsed.adminPassword ?? null,
      teachers,
    };
    memoryAuthStore = store;
    if (migrated) {
      writeAuthStoreAtomic(store);
    }
    return store;
  } catch {
    return memoryAuthStore || createInitialAuthStore();
  }
}

function hashTokenId(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function issueSession(role: 'teacher' | 'admin', teacherId?: string): string {
  const ttl = role === 'admin' ? ADMIN_SESSION_TTL_MS : TEACHER_SESSION_TTL_MS;
  const entry: SessionEntry = {
    role,
    teacherId,
    expiresAt: Date.now() + ttl,
  };
  const payload = Buffer.from(
    JSON.stringify({ ...entry, nonce: crypto.randomBytes(12).toString('hex') }),
    'utf8',
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSigningKey()).update(payload).digest('base64url');
  const token = `${payload}.${sig}`;
  sessions.set(token, entry);
  return token;
}

function readBearerToken(req: Request): string {
  const header = String(req.headers.authorization || '');
  if (!header.toLowerCase().startsWith('bearer ')) return '';
  return header.slice(7).trim();
}

function getValidSession(token: string, expectedRole?: 'teacher' | 'admin'): SessionEntry | null {
  if (!token) return null;
  if (revokedTokenHashes.has(hashTokenId(token))) return null;

  const cached = sessions.get(token);
  if (cached) {
    if (Date.now() > cached.expiresAt) {
      sessions.delete(token);
      return null;
    }
    if (expectedRole && cached.role !== expectedRole) return null;
    return cached;
  }

  // Stateless HMAC verification so sessions survive Vercel serverless cold starts
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSigningKey())
      .update(payload)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Partial<SessionEntry>;
    if (decoded.role !== 'teacher' && decoded.role !== 'admin') return null;
    if (typeof decoded.expiresAt !== 'number' || Date.now() > decoded.expiresAt) return null;
    if (expectedRole && decoded.role !== expectedRole) return null;
    return {
      role: decoded.role,
      teacherId: decoded.teacherId,
      expiresAt: decoded.expiresAt,
    };
  } catch {
    return null;
  }
}

function revokeTeacherSessions(teacherId: string): void {
  for (const [token, entry] of sessions.entries()) {
    if (entry.role === 'teacher' && entry.teacherId === teacherId) {
      sessions.delete(token);
      revokedTokenHashes.add(hashTokenId(token));
    }
  }
}

function checkRateLimit(req: Request, bucketKey: string, maxAttempts = 20, windowMs = 15 * 60 * 1000): boolean {
  const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
  const key = `${bucketKey}:${ip}`;
  const now = Date.now();
  const existing = rateLimitBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxAttempts) {
    return false;
  }
  existing.count += 1;
  return true;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = readBearerToken(req);
  const session = getValidSession(token, 'admin');
  if (!session) {
    res.status(401).json({ error: 'Sesi admin tidak valid atau sudah berakhir. Silakan verifikasi ulang.' });
    return;
  }
  next();
}

// Public non-sensitive teacher list (no passwords or hashes)
app.get('/api/auth/teachers', (_req: Request, res: Response) => {
  const store = loadAuthStore();
  const teachers = store.teachers
    .filter((t) => t.isActive)
    .map((t) => ({
      id: t.id,
      username: t.username,
      fullName: t.fullName,
      nickname: t.nickname ?? '',
      school: t.school,
    }));
  res.json({ teachers });
});

// Teacher Login
app.post('/api/auth/login', (req: Request, res: Response) => {
  if (!checkRateLimit(req, 'teacher_login')) {
    res.status(429).json({ error: 'Terlalu banyak percobaan login. Tunggu beberapa saat lalu coba lagi.' });
    return;
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'Username dan password wajib diisi.' });
    return;
  }

  const store = loadAuthStore();
  const teacher = store.teachers.find((t) => t.username.trim().toLowerCase() === username);

  if (!teacher || !verifyPasswordHash(password, teacher.password)) {
    res.status(401).json({ error: 'Username atau password tidak sesuai. Silakan periksa kembali akun Anda.' });
    return;
  }

  if (!teacher.isActive) {
    res.status(403).json({ error: 'Akun guru ini sedang dinonaktifkan oleh admin MGMP.' });
    return;
  }

  const token = issueSession('teacher', teacher.id);
  res.json({
    token,
    teacher: toSafeTeacher(teacher),
  });
});

// Teacher current profile check (always reads latest name/school from store)
app.get('/api/auth/me', (req: Request, res: Response) => {
  const token = readBearerToken(req);
  const session = getValidSession(token, 'teacher');
  if (!session || !session.teacherId) {
    res.status(401).json({ error: 'Sesi guru tidak valid.' });
    return;
  }
  const store = loadAuthStore();
  const teacher = store.teachers.find((t) => t.id === session.teacherId && t.isActive);
  if (!teacher) {
    sessions.delete(token);
    revokedTokenHashes.add(hashTokenId(token));
    res.status(401).json({ error: 'Akun guru tidak lagi aktif.' });
    return;
  }
  res.json({ teacher: toSafeTeacher(teacher) });
});

// Teacher Logout
app.post('/api/auth/logout', (req: Request, res: Response) => {
  const token = readBearerToken(req);
  if (token) {
    sessions.delete(token);
    revokedTokenHashes.add(hashTokenId(token));
  }
  res.json({ ok: true });
});

// Admin Auth Status
app.get('/api/admin/status', (req: Request, res: Response) => {
  const envPass = getEnvAdminPasscode();
  const store = loadAuthStore();
  const source: 'env' | 'claimed' | 'none' = envPass
    ? 'env'
    : store.adminPassword
      ? 'claimed'
      : 'none';
  const token = readBearerToken(req);
  const authenticated = Boolean(getValidSession(token, 'admin'));
  res.json({
    configured: source !== 'none',
    source,
    authenticated,
  });
});

// First-Run Admin Password Claim (locks permanently once claimed or if env var is set)
app.post('/api/admin/claim', (req: Request, res: Response) => {
  if (!checkRateLimit(req, 'admin_claim', 10)) {
    res.status(429).json({ error: 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.' });
    return;
  }
  if (getEnvAdminPasscode()) {
    res.status(409).json({ error: 'Password admin sudah diatur melalui konfigurasi server (ADMIN_PASSCODE).' });
    return;
  }
  const store = loadAuthStore();
  if (store.adminPassword) {
    res.status(409).json({ error: 'Password admin sudah dibuat sebelumnya. Silakan masuk dengan password admin.' });
    return;
  }

  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  if (password.length < 4 || password.length > 128) {
    res.status(400).json({ error: 'Password admin minimal 4 karakter.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Konfirmasi password tidak cocok.' });
    return;
  }

  store.adminPassword = hashPassword(password);
  writeAuthStoreAtomic(store);

  const token = issueSession('admin');
  res.status(201).json({
    token,
    source: 'claimed',
  });
});

// Admin Login
app.post('/api/admin/login', (req: Request, res: Response) => {
  if (!checkRateLimit(req, 'admin_login', 15)) {
    res.status(429).json({ error: 'Terlalu banyak percobaan login admin. Tunggu beberapa saat.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Password admin wajib diisi.' });
    return;
  }

  const envPass = getEnvAdminPasscode();
  const store = loadAuthStore();

  let valid = false;
  let source: 'env' | 'claimed' = 'claimed';

  if (envPass) {
    valid = safeEqualStrings(password, envPass);
    source = 'env';
  } else if (store.adminPassword) {
    valid = verifyPasswordHash(password, store.adminPassword);
    source = 'claimed';
  } else {
    res.status(409).json({ error: 'Password admin belum dibuat. Silakan lakukan pengaturan awal.' });
    return;
  }

  if (!valid) {
    res.status(401).json({ error: 'Password admin tidak sesuai.' });
    return;
  }

  const token = issueSession('admin');
  res.json({ token, source });
});

// Admin Logout
app.post('/api/admin/logout', (req: Request, res: Response) => {
  const token = readBearerToken(req);
  if (token) {
    sessions.delete(token);
    revokedTokenHashes.add(hashTokenId(token));
  }
  res.json({ ok: true });
});

// Admin Change Claimed Password
app.post('/api/admin/change-password', requireAdmin, (req: Request, res: Response) => {
  if (getEnvAdminPasscode()) {
    res.status(400).json({
      error: 'Password admin dikelola melalui variabel server ADMIN_PASSCODE. Ubah lewat Settings > Secrets.',
    });
    return;
  }
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  const store = loadAuthStore();
  if (!verifyPasswordHash(currentPassword, store.adminPassword)) {
    res.status(401).json({ error: 'Password admin saat ini tidak sesuai.' });
    return;
  }
  if (newPassword.length < 4 || newPassword.length > 128) {
    res.status(400).json({ error: 'Password baru minimal 4 karakter.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'Konfirmasi password baru tidak cocok.' });
    return;
  }

  store.adminPassword = hashPassword(newPassword);
  writeAuthStoreAtomic(store);
  res.json({ ok: true });
});

// Admin CRUD: List all teachers (includes member login code for admin visibility only)
app.get('/api/admin/teachers', requireAdmin, (_req: Request, res: Response) => {
  const store = loadAuthStore();
  res.json({ teachers: store.teachers.map(toAdminTeacher) });
});

// Admin CRUD: Create teacher
app.post('/api/admin/teachers', requireAdmin, (req: Request, res: Response) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
  const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim().slice(0, 60) : '';
  const school = typeof req.body?.school === 'string' ? req.body.school.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : true;

  if (!USERNAME_PATTERN.test(username)) {
    res.status(400).json({
      error: 'Username harus 3–40 karakter dan hanya boleh huruf, angka, titik (.), garis bawah (_), atau strip (-).',
    });
    return;
  }
  if (!fullName || fullName.length > 120) {
    res.status(400).json({ error: 'Nama lengkap guru wajib diisi (maksimal 120 karakter).' });
    return;
  }
  if (!school || school.length > 120) {
    res.status(400).json({ error: 'Asal sekolah wajib diisi (maksimal 120 karakter).' });
    return;
  }
  if (password.length < 1 || password.length > 128) {
    res.status(400).json({ error: 'Password guru wajib diisi.' });
    return;
  }

  const store = loadAuthStore();
  if (store.teachers.some((t) => t.username.trim().toLowerCase() === username)) {
    res.status(409).json({ error: `Username "${username}" sudah digunakan guru lain.` });
    return;
  }

  const now = new Date().toISOString();
  const record: StoredTeacherRecord = {
    id: `tch_${crypto.randomUUID()}`,
    username,
    fullName,
    nickname,
    school,
    isActive,
    password: hashPassword(password),
    memberPasscode: password,
    createdAt: now,
    updatedAt: now,
  };
  store.teachers.push(record);
  writeAuthStoreAtomic(store);
  res.status(201).json({ teacher: toAdminTeacher(record) });
});

// Admin CRUD: Update teacher & optionally reset password
app.put('/api/admin/teachers/:id', requireAdmin, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const store = loadAuthStore();
  const idx = store.teachers.findIndex((t) => t.id === id);
  if (idx < 0) {
    res.status(404).json({ error: 'Data guru tidak ditemukan.' });
    return;
  }

  const current = store.teachers[idx];
  const username =
    typeof req.body?.username === 'string'
      ? req.body.username.trim().toLowerCase()
      : current.username;
  const fullName =
    typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : current.fullName;
  const nickname =
    typeof req.body?.nickname === 'string'
      ? req.body.nickname.trim().slice(0, 60)
      : (current.nickname ?? '');
  const school =
    typeof req.body?.school === 'string' ? req.body.school.trim() : current.school;
  const isActive =
    typeof req.body?.isActive === 'boolean' ? req.body.isActive : current.isActive;
  const newPassword =
    typeof req.body?.password === 'string' ? req.body.password : '';

  if (!USERNAME_PATTERN.test(username)) {
    res.status(400).json({
      error: 'Username harus 3–40 karakter dan hanya boleh huruf, angka, titik (.), garis bawah (_), atau strip (-).',
    });
    return;
  }
  if (!fullName || fullName.length > 120) {
    res.status(400).json({ error: 'Nama lengkap guru wajib diisi (maksimal 120 karakter).' });
    return;
  }
  if (!school || school.length > 120) {
    res.status(400).json({ error: 'Asal sekolah wajib diisi (maksimal 120 karakter).' });
    return;
  }
  if (newPassword !== '' && newPassword.length > 128) {
    res.status(400).json({ error: 'Password baru terlalu panjang (maksimal 128 karakter).' });
    return;
  }
  if (store.teachers.some((t) => t.id !== id && t.username.trim().toLowerCase() === username)) {
    res.status(409).json({ error: `Username "${username}" sudah digunakan guru lain.` });
    return;
  }

  const updated: StoredTeacherRecord = {
    ...current,
    username,
    fullName,
    nickname,
    school,
    isActive,
    password: newPassword !== '' ? hashPassword(newPassword) : current.password,
    memberPasscode: newPassword !== '' ? newPassword : current.memberPasscode,
    updatedAt: new Date().toISOString(),
  };

  store.teachers[idx] = updated;
  writeAuthStoreAtomic(store);

  // Revoke active sessions if deactivated or password was changed
  if (!updated.isActive || newPassword !== '') {
    revokeTeacherSessions(id);
  }

  res.json({ teacher: toAdminTeacher(updated) });
});

// Admin CRUD: Delete teacher
app.delete('/api/admin/teachers/:id', requireAdmin, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const store = loadAuthStore();
  const idx = store.teachers.findIndex((t) => t.id === id);
  if (idx < 0) {
    res.status(404).json({ error: 'Data guru tidak ditemukan.' });
    return;
  }

  store.teachers.splice(idx, 1);
  writeAuthStoreAtomic(store);
  revokeTeacherSessions(id);
  removeTeacherWorkspace(id);
  res.json({ ok: true });
});

// =============================================================================
// Per-Teacher Isolated Workspace & Document Archive Storage
// =============================================================================
const WORKSPACES_DIR = path.join(DATA_DIR, 'workspaces');
const SAFE_TEACHER_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;

interface StoredTeacherWorkspace {
  version: number;
  updatedAt: string;
  profile: Record<string, unknown>;
  coverConfig: Record<string, unknown>;
  documents: unknown[];
  analysisDataset: Record<string, unknown>;
  rubricRecords: unknown[];
}

function getTeacherWorkspacePath(teacherId: string): string | null {
  const clean = String(teacherId || '').trim();
  if (!SAFE_TEACHER_ID_RE.test(clean)) return null;
  const resolved = path.resolve(WORKSPACES_DIR, `${clean}.json`);
  const base = path.resolve(WORKSPACES_DIR) + path.sep;
  if (!resolved.startsWith(base)) return null;
  return resolved;
}

function readTeacherWorkspace(teacherId: string): StoredTeacherWorkspace | null {
  const filePath = getTeacherWorkspacePath(teacherId);
  if (!filePath) return null;
  if (memoryWorkspaces.has(teacherId) && !fs.existsSync(filePath)) {
    return memoryWorkspaces.get(teacherId) || null;
  }
  if (!fs.existsSync(filePath)) return memoryWorkspaces.get(teacherId) || null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredTeacherWorkspace>;
    if (!parsed || typeof parsed !== 'object') return memoryWorkspaces.get(teacherId) || null;
    if (!parsed.profile || typeof parsed.profile !== 'object') return memoryWorkspaces.get(teacherId) || null;
    const ws: StoredTeacherWorkspace = {
      version: 1,
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
      profile: parsed.profile as Record<string, unknown>,
      coverConfig: (parsed.coverConfig && typeof parsed.coverConfig === 'object'
        ? parsed.coverConfig
        : {}) as Record<string, unknown>,
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      analysisDataset: (parsed.analysisDataset && typeof parsed.analysisDataset === 'object'
        ? parsed.analysisDataset
        : {}) as Record<string, unknown>,
      rubricRecords: Array.isArray(parsed.rubricRecords) ? parsed.rubricRecords : [],
    };
    memoryWorkspaces.set(teacherId, ws);
    return ws;
  } catch {
    return memoryWorkspaces.get(teacherId) || null;
  }
}

function writeTeacherWorkspaceAtomic(teacherId: string, data: StoredTeacherWorkspace): boolean {
  const filePath = getTeacherWorkspacePath(teacherId);
  if (!filePath) return false;
  memoryWorkspaces.set(teacherId, data);
  try {
    fs.mkdirSync(WORKSPACES_DIR, { recursive: true });
    const tmpFile = `${filePath}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, filePath);
  } catch (err) {
    console.warn('[DITO Workspace] Disk write skipped, using memory fallback:', err instanceof Error ? err.message : err);
  }
  return true;
}

function removeTeacherWorkspace(teacherId: string): void {
  memoryWorkspaces.delete(teacherId);
  const filePath = getTeacherWorkspacePath(teacherId);
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

function requireWorkspaceOwner(req: Request, res: Response): string | null {
  const token = readBearerToken(req);
  const session = getValidSession(token);
  if (!session) {
    res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir.' });
    return null;
  }
  if (session.role === 'admin') {
    return 'admin_workspace';
  }
  if (!session.teacherId) {
    res.status(401).json({ error: 'Sesi login guru tidak valid.' });
    return null;
  }
  const store = loadAuthStore();
  const teacher = store.teachers.find((t) => t.id === session.teacherId && t.isActive);
  if (!teacher) {
    res.status(401).json({ error: 'Akun guru tidak ditemukan atau sudah dinonaktifkan.' });
    return null;
  }
  return teacher.id;
}

app.get('/api/workspace', (req: Request, res: Response) => {
  const ownerId = requireWorkspaceOwner(req, res);
  if (!ownerId) return;
  const workspace = readTeacherWorkspace(ownerId);
  res.json({ workspace });
});

app.put('/api/workspace', (req: Request, res: Response) => {
  const ownerId = requireWorkspaceOwner(req, res);
  if (!ownerId) return;

  const body = req.body as Partial<StoredTeacherWorkspace> | null;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Data workspace tidak valid.' });
    return;
  }
  if (!body.profile || typeof body.profile !== 'object' || Array.isArray(body.profile)) {
    res.status(400).json({ error: 'Data profil sekolah tidak valid.' });
    return;
  }
  if (!Array.isArray(body.documents)) {
    res.status(400).json({ error: 'Daftar dokumen arsip harus berupa array.' });
    return;
  }

  const workspace: StoredTeacherWorkspace = {
    version: 1,
    updatedAt: new Date().toISOString(),
    profile: body.profile as Record<string, unknown>,
    coverConfig: (body.coverConfig && typeof body.coverConfig === 'object' && !Array.isArray(body.coverConfig)
      ? body.coverConfig
      : {}) as Record<string, unknown>,
    documents: body.documents,
    analysisDataset: (body.analysisDataset && typeof body.analysisDataset === 'object' && !Array.isArray(body.analysisDataset)
      ? body.analysisDataset
      : {}) as Record<string, unknown>,
    rubricRecords: Array.isArray(body.rubricRecords) ? body.rubricRecords : [],
  };

  if (!writeTeacherWorkspaceAtomic(ownerId, workspace)) {
    res.status(500).json({ error: 'Gagal menyimpan data workspace.' });
    return;
  }
  res.json({ ok: true, updatedAt: workspace.updatedAt });
});

// Return JSON instead of HTML for unexpected API errors (including malformed JSON bodies)
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status =
    typeof (err as { status?: unknown })?.status === 'number'
      ? (err as { status: number }).status
      : typeof (err as { statusCode?: unknown })?.statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
  const message =
    err instanceof Error && err.message
      ? err.message
      : 'Terjadi kesalahan internal pada server.';
  console.error('[DITO API Unhandled Error]', message);
  if (res.headersSent) return;
  res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
});

// Mount Vite in dev or serve static dist in production
async function startServer(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  } else {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(/* @vite-ignore */ vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DITO (Digital Teacher Organizer) server running on http://localhost:${PORT}`);
  });
}

if (!IS_VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
