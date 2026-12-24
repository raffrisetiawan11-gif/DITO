import React, { useEffect, useState } from 'react';
import { useDocumentAutoSave } from '../utils/useAutoSave';
import { parseApiJsonResponse } from '../utils/apiResponse';
import { Loader2, Sparkles, AlertCircle, PenLine, Plus, Trash2, FileCode2, ClipboardList, FileSpreadsheet, Printer } from 'lucide-react';
import type { KisiKisiRow, SavedDocument, SchoolProfile, SoalData, SoalItem } from '../types';
import { Letterhead, SignatureBlock } from './Letterhead';
import { DocActionBar } from './DocActionBar';
import { copyPlainText, exportHtmlToWord, exportRowsToCsv, printElementDocument } from '../utils/exporters';
import { MateriFieldWithPicker, TpFieldWithPicker } from './SavedSourcePicker';
import { QuickPromptModal } from './QuickPromptModal';
import { LkpdGeneratorView } from './LkpdGeneratorView';
import { buildSoalPrompt } from '../utils/promptBuilder';

const TIPE_SOAL_LIST = [
  'Pilihan Ganda',
  'PG Kompleks',
  'Menjodohkan',
  'Isian',
  'Esai',
];

interface SoalGeneratorViewProps {
  profile: SchoolProfile;
  documents: SavedDocument[];
  initialDoc?: SavedDocument | null;
  initialMainTab?: 'soal' | 'lkpd';
  onSaveDocument: (doc: SavedDocument) => void;
}

type SoalTab = 'semua' | 'siswa' | 'kisi' | 'naskah' | 'kunci';

export function SoalGeneratorView({
  profile,
  documents,
  initialDoc,
  initialMainTab,
  onSaveDocument,
}: SoalGeneratorViewProps) {
  const [activeMainTab, setActiveMainTab] = useState<'soal' | 'lkpd'>(initialMainTab || 'soal');
  const [jenisAsesmen, setJenisAsesmen] = useState('Sumatif Tengah Semester (STS)');
  const [kelas, setKelas] = useState('8');
  const [semester, setSemester] = useState('Ganjil');
  const [topik, setTopik] = useState('Recount Text & Simple Past Tense');
  const [selectedTps, setSelectedTps] = useState<string[]>([]);
  const [jumlahSoal, setJumlahSoal] = useState(10);
  const [waktuPengerjaan, setWaktuPengerjaan] = useState('60 menit');
  const [levelKognitif, setLevelKognitif] = useState('Campuran C1–C6 (Proporsional HOTS)');
  const [tipeSoal, setTipeSoal] = useState<string[]>(['Pilihan Ganda', 'Esai']);
  const [showPromptModal, setShowPromptModal] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<SoalData | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SoalTab>('siswa');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (initialMainTab) setActiveMainTab(initialMainTab);
  }, [initialMainTab]);

  useEffect(() => {
    if (!initialDoc) return;
    if (initialDoc.category === 'lkpd') {
      setActiveMainTab('lkpd');
      return;
    }
    if (initialDoc.category === 'soal') {
      setActiveMainTab('soal');
      const d = initialDoc.data as SoalData;
      setData(d);
      setDocId(initialDoc.id);
      setJenisAsesmen(d.jenisAsesmen || 'Sumatif Harian');
      setKelas(d.kelas || '8');
      setSemester(d.semester || 'Ganjil');
      setTopik(d.topik || '');
      const existingTps = Array.from(
        new Set((d.kisiKisi || []).map((k) => k.tujuanPembelajaran).filter(Boolean)),
      );
      if (existingTps.length > 0) setSelectedTps(existingTps);
    }
  }, [initialDoc]);

  const toggleTipe = (val: string) => {
    setTipeSoal((prev) => {
      if (prev.includes(val)) {
        return prev.length === 1 ? prev : prev.filter((x) => x !== val);
      }
      return [...prev, val];
    });
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/generate/soal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jenisAsesmen,
          kelas,
          semester,
          topik,
          tujuanPembelajaran: selectedTps,
          jumlahSoal,
          levelKognitif,
          tipeSoal,
          waktuPengerjaan,
        }),
      });
      const payload = await parseApiJsonResponse<{ data?: SoalData; error?: string }>(
        res,
        'Gagal menyusun soal dan kisi-kisi.',
      );
      const generated = payload.data as SoalData;
      const newId = `soal_${Date.now()}`;
      setData(generated);
      setDocId(newId);
      setActiveTab('siswa');
      onSaveDocument({
        id: newId,
        category: 'soal',
        title: generated.judul || `${generated.jenisAsesmen} Kelas ${generated.kelas}`,
        subtitle: `${generated.soal.length} soal · ${generated.topik}`,
        kelas: generated.kelas,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        data: generated,
      });
      setSavedMsg('Tersimpan otomatis ke arsip lokal.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan jaringan.');
    } finally {
      setLoading(false);
    }
  };

  const handleStartManual = () => {
    const baseTp = selectedTps[0] || `Peserta didik mampu memahami dan menggunakan ${topik}.`;
    const firstTipe = tipeSoal[0] || 'Pilihan Ganda';
    const manual: SoalData = {
      judul: `${jenisAsesmen} Bahasa Inggris Kelas ${kelas}`,
      jenisAsesmen,
      kelas,
      semester,
      topik: topik || 'Materi Bahasa Inggris',
      waktuPengerjaan,
      petunjukUmum: [
        'Berdoalah sebelum mengerjakan soal.',
        'Tuliskan nama lengkap, kelas, dan nomor absen pada lembar jawaban.',
        'Kerjakan soal yang dianggap mudah terlebih dahulu dengan jujur dan teliti.',
      ],
      kisiKisi: [
        {
          no: 1,
          tujuanPembelajaran: baseTp,
          materi: topik || 'Materi Bahasa Inggris',
          indikatorSoal: 'Disajikan sebuah teks/kalimat, peserta didik dapat menjawab pertanyaan sesuai konteks.',
          levelKognitif: 'C2',
          bentukSoal: firstTipe,
          noSoal: 1,
        },
      ],
      soal: [
        {
          no: 1,
          tipe: firstTipe,
          levelKognitif: 'C2',
          stimulus: '',
          pertanyaan: 'Tulis pertanyaan soal di sini...',
          opsi:
            firstTipe === 'Pilihan Ganda'
              ? ['A. Opsi A', 'B. Opsi B', 'C. Opsi C', 'D. Opsi D']
              : [],
          kunci: firstTipe === 'Pilihan Ganda' ? 'A' : 'Tulis kunci jawaban...',
          skor: firstTipe === 'Pilihan Ganda' ? 1 : 5,
          pembahasan: 'Tulis pembahasan singkat di sini.',
        },
      ],
      pedomanPenskoran: 'Nilai Akhir = (Skor Perolehan ÷ Total Skor Maksimal) × 100.',
    };
    setData(manual);
    setDocId(null);
    setActiveTab('semua');
    setError('');
    setSavedMsg('Mode isi sendiri siap diedit. Klik Simpan setelah selesai.');
  };

  const handleAddQuestionRow = () => {
    if (!data) return;
    const nextNo = data.soal.length + 1;
    const defaultTp = selectedTps[nextNo % Math.max(1, selectedTps.length)] || selectedTps[0] || `Peserta didik memahami ${data.topik}.`;
    const defaultTipe = tipeSoal[0] || 'Pilihan Ganda';
    const newKisi: KisiKisiRow = {
      no: nextNo,
      tujuanPembelajaran: defaultTp,
      materi: data.topik,
      indikatorSoal: 'Tulis indikator soal...',
      levelKognitif: 'C3',
      bentukSoal: defaultTipe,
      noSoal: nextNo,
    };
    const newSoal: SoalItem = {
      no: nextNo,
      tipe: defaultTipe,
      levelKognitif: 'C3',
      stimulus: '',
      pertanyaan: 'Tulis pertanyaan soal baru...',
      opsi:
        defaultTipe === 'Pilihan Ganda'
          ? ['A. Opsi A', 'B. Opsi B', 'C. Opsi C', 'D. Opsi D']
          : [],
      kunci: defaultTipe === 'Pilihan Ganda' ? 'A' : 'Tulis kunci jawaban...',
      skor: defaultTipe === 'Pilihan Ganda' ? 1 : 5,
      pembahasan: '',
    };
    setData({
      ...data,
      kisiKisi: [...data.kisiKisi, newKisi],
      soal: [...data.soal, newSoal],
    });
  };

  const handleDeleteQuestion = (idx: number) => {
    if (!data || data.soal.length <= 1) return;
    const nextSoal = data.soal
      .filter((_, i) => i !== idx)
      .map((s, i) => ({ ...s, no: i + 1 }));
    const nextKisi = data.kisiKisi
      .filter((_, i) => i !== idx)
      .map((k, i) => ({ ...k, no: i + 1, noSoal: i + 1 }));
    setData({ ...data, soal: nextSoal, kisiKisi: nextKisi });
  };

  const handleSaveChanges = () => {
    if (!data) return;
    const id = docId || `soal_${Date.now()}`;
    setDocId(id);
    onSaveDocument({
      id,
      category: 'soal',
      title: data.judul || `${data.jenisAsesmen} Kelas ${data.kelas}`,
      subtitle: `${data.soal.length} soal · ${data.topik}`,
      kelas: data.kelas,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data,
    });
    setSavedMsg('Perubahan berhasil disimpan.');
    setTimeout(() => setSavedMsg(''), 2500);
  };

  useDocumentAutoSave(
    Boolean(data),
    data ? `${docId || 'new'}::${JSON.stringify(data)}` : null,
    () => {
      if (!data) return;
      const id = docId || `soal_${Date.now()}`;
      setDocId(id);
      onSaveDocument({
        id,
        category: 'soal',
        title: data.judul || `${data.jenisAsesmen} Kelas ${data.kelas}`,
        subtitle: `${data.soal.length} soal · ${data.topik}`,
        kelas: data.kelas,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        data,
      });
      setSavedMsg('Tersimpan otomatis.');
      setTimeout(() => setSavedMsg(''), 2200);
    },
    800,
  );

  const buildStudentWordBody = (d: SoalData) => `
    <h2 style="text-align:center;margin-bottom:2px;">${d.judul.toUpperCase()}</h2>
    <p style="text-align:center;margin-top:0;font-size:10pt;">${d.jenisAsesmen} &middot; Mata Pelajaran: Bahasa Inggris &middot; Kelas ${d.kelas} / Semester ${d.semester} &middot; Waktu: ${d.waktuPengerjaan}</p>
    <table style="margin-top:10px;margin-bottom:14px;font-size:10pt;">
      <tbody>
        <tr>
          <td style="width:45%;padding:6px 8px;"><strong>Nama Lengkap:</strong> .................................</td>
          <td style="width:28%;padding:6px 8px;"><strong>Kelas / Absen:</strong> ${d.kelas} / .......</td>
          <td style="width:27%;padding:6px 8px;"><strong>Hari / Tgl:</strong> ................</td>
        </tr>
        <tr>
          <td colspan="2" style="padding:6px 8px;"><strong>No. Peserta:</strong> .......................................</td>
          <td style="padding:6px 8px;"><strong>Nilai:</strong> ................</td>
        </tr>
      </tbody>
    </table>
    <p><strong>Petunjuk Pengerjaan:</strong></p>
    <ol>${d.petunjukUmum.map((p) => `<li>${p}</li>`).join('')}</ol>
    <hr style="border:none;border-top:1px solid #94a3b8;margin:10px 0 14px;" />
    ${d.soal
      .map(
        (s) => `<div style="margin-bottom:12px;page-break-inside:avoid;">
          ${s.stimulus ? `<p style="background:#f8fafc;border:1px solid #cbd5e1;padding:6px 8px;white-space:pre-line;">${s.stimulus}</p>` : ''}
          <p style="margin-bottom:4px;"><strong>${s.no}.</strong> ${s.pertanyaan}</p>
          ${
            s.opsi.length > 0
              ? `<ul style="list-style:none;padding-left:18px;margin-top:2px;">${s.opsi.map((o) => `<li>${o}</li>`).join('')}</ul>`
              : `<div style="margin-top:10px;border-bottom:1px dotted #94a3b8;height:18px;"></div><div style="margin-top:8px;border-bottom:1px dotted #94a3b8;height:18px;"></div>`
          }
        </div>`,
      )
      .join('')}
  `;

  const buildKisiWordBody = (d: SoalData) => `
    <h2 style="text-align:center;margin-bottom:2px;">KISI-KISI SOAL — ${d.judul.toUpperCase()}</h2>
    <p style="text-align:center;margin-top:0;font-size:10pt;">${d.jenisAsesmen} &middot; Kelas ${d.kelas} / Semester ${d.semester} &middot; Waktu: ${d.waktuPengerjaan}</p>
    <table>
      <thead><tr><th>No</th><th>Tujuan Pembelajaran</th><th>Materi</th><th>Indikator Soal</th><th>Level</th><th>Bentuk</th><th>No. Soal</th></tr></thead>
      <tbody>${d.kisiKisi.map((k) => `<tr><td>${k.no}</td><td>${k.tujuanPembelajaran}</td><td>${k.materi}</td><td>${k.indikatorSoal}</td><td>${k.levelKognitif}</td><td>${k.bentukSoal}</td><td>${k.noSoal}</td></tr>`).join('')}</tbody>
    </table>
  `;

  const buildKunciWordBody = (d: SoalData) => `
    <h2 style="text-align:center;margin-bottom:2px;">KUNCI JAWABAN &amp; PEDOMAN PENSKORAN</h2>
    <p style="text-align:center;margin-top:0;font-size:10pt;">${d.judul} &middot; Kelas ${d.kelas} / Semester ${d.semester}</p>
    <table>
      <thead><tr><th>No</th><th>Tipe</th><th>Kunci Jawaban</th><th>Skor</th><th>Pembahasan</th></tr></thead>
      <tbody>${d.soal.map((s) => `<tr><td>${s.no}</td><td>${s.tipe}</td><td><strong>${s.kunci}</strong></td><td>${s.skor}</td><td>${s.pembahasan}</td></tr>`).join('')}</tbody>
    </table>
    <p><strong>Pedoman Penskoran:</strong> ${d.pedomanPenskoran}</p>
  `;

  const buildWordBody = (d: SoalData) => `
    <h2 style="text-align:center;margin-bottom:2px;">${d.judul.toUpperCase()}</h2>
    <p style="text-align:center;margin-top:0;font-size:10pt;">${d.jenisAsesmen} &middot; Kelas ${d.kelas} / Semester ${d.semester} &middot; Waktu: ${d.waktuPengerjaan}</p>

    <h3>A. Kisi-Kisi Soal</h3>
    <table>
      <thead><tr><th>No</th><th>Tujuan Pembelajaran</th><th>Materi</th><th>Indikator Soal</th><th>Level</th><th>Bentuk</th><th>No. Soal</th></tr></thead>
      <tbody>${d.kisiKisi.map((k) => `<tr><td>${k.no}</td><td>${k.tujuanPembelajaran}</td><td>${k.materi}</td><td>${k.indikatorSoal}</td><td>${k.levelKognitif}</td><td>${k.bentukSoal}</td><td>${k.noSoal}</td></tr>`).join('')}</tbody>
    </table>

    <h3 style="page-break-before:always;">B. Naskah Soal</h3>
    <p><strong>Petunjuk Umum:</strong></p>
    <ol>${d.petunjukUmum.map((p) => `<li>${p}</li>`).join('')}</ol>
    ${d.soal
      .map(
        (s) => `<div style="margin-bottom:12px;">
          ${s.stimulus ? `<p style="background:#f8fafc;border:1px solid #cbd5e1;padding:6px 8px;white-space:pre-line;">${s.stimulus}</p>` : ''}
          <p><strong>${s.no}.</strong> ${s.pertanyaan} <em style="color:#475569;font-size:8.5pt;">[${s.tipe} · ${s.levelKognitif}]</em></p>
          ${s.opsi.length > 0 ? `<ul style="list-style:none;padding-left:16px;margin-top:2px;">${s.opsi.map((o) => `<li>${o}</li>`).join('')}</ul>` : ''}
        </div>`,
      )
      .join('')}

    <h3 style="page-break-before:always;">C. Kunci Jawaban & Pembahasan</h3>
    <table>
      <thead><tr><th>No</th><th>Tipe</th><th>Kunci Jawaban</th><th>Skor</th><th>Pembahasan</th></tr></thead>
      <tbody>${d.soal.map((s) => `<tr><td>${s.no}</td><td>${s.tipe}</td><td><strong>${s.kunci}</strong></td><td>${s.skor}</td><td>${s.pembahasan}</td></tr>`).join('')}</tbody>
    </table>
    <p><strong>Pedoman Penskoran:</strong> ${d.pedomanPenskoran}</p>
  `;

  const handleCopy = async () => {
    if (!data) return;
    const text = [
      data.judul,
      `${data.jenisAsesmen} | Kelas ${data.kelas} / ${data.semester} | ${data.waktuPengerjaan}`,
      '',
      ...data.soal.map((s) =>
        [
          s.stimulus ? `[Teks]\n${s.stimulus}` : '',
          `${s.no}. ${s.pertanyaan}`,
          ...s.opsi,
          `Kunci: ${s.kunci} (Skor ${s.skor})`,
          '',
        ]
          .filter(Boolean)
          .join('\n'),
      ),
    ].join('\n');
    await copyPlainText(text);
  };

  const handleExportCsv = () => {
    if (!data) return;
    exportRowsToCsv(
      `Kisi_Kisi_Soal_Kls_${data.kelas}.csv`,
      ['No', 'Tujuan Pembelajaran', 'Materi', 'Indikator Soal', 'Level Kognitif', 'Bentuk Soal', 'No Soal', 'Kunci', 'Skor'],
      data.kisiKisi.map((k) => {
        const matched = data.soal.find((s) => s.no === k.noSoal);
        return [k.no, k.tujuanPembelajaran, k.materi, k.indikatorSoal, k.levelKognitif, k.bentukSoal, k.noSoal, matched?.kunci || '', matched?.skor || 0];
      }),
    );
  };

  const isStudentMode = activeTab === 'siswa';
  const showKisi = activeTab === 'semua' || activeTab === 'kisi';
  const showNaskah = activeTab === 'semua' || activeTab === 'naskah' || activeTab === 'siswa';
  const showKunci = activeTab === 'semua' || activeTab === 'kunci';
  const lkpdCount = documents.filter((d) => d.category === 'lkpd').length;

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Pembuatan Soal, Kisi-Kisi &amp; LKPD
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Buat paket Soal &amp; Kisi-Kisi serta Materi &amp; LKPD lengkap dengan versi lembar siswa yang siap langsung dicetak dan dibagikan ke siswa.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/80 border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveMainTab('soal')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
              activeMainTab === 'soal'
                ? 'bg-[#0f1f4b] text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Soal &amp; Kisi-Kisi
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('lkpd')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
              activeMainTab === 'lkpd'
                ? 'bg-[#0f1f4b] text-white shadow-xs'
                : 'text-slate-700 hover:text-slate-950 hover:bg-white/60'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Materi &amp; LKPD
            {lkpdCount > 0 && (
              <span
                className={`px-1.5 py-0.5 text-[10px] font-mono rounded-md ${
                  activeMainTab === 'lkpd'
                    ? 'bg-white/20 text-amber-200'
                    : 'bg-white text-slate-600'
                }`}
              >
                {lkpdCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeMainTab === 'lkpd' && (
        <LkpdGeneratorView
          embedded
          profile={profile}
          documents={documents}
          initialDoc={initialDoc?.category === 'lkpd' ? initialDoc : null}
          onSaveDocument={onSaveDocument}
        />
      )}

      {activeMainTab === 'soal' && (
        <>
      <form
        onSubmit={handleGenerate}
        className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Jenis Asesmen</span>
            <select value={jenisAsesmen} onChange={(e) => setJenisAsesmen(e.target.value)} className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="Formatif">Formatif</option>
              <option value="Sumatif Harian">Sumatif Harian</option>
              <option value="Sumatif Tengah Semester (STS)">STS (Tengah Semester)</option>
              <option value="Sumatif Akhir Semester (SAS)">SAS (Akhir Semester)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Kelas</span>
            <select value={kelas} onChange={(e) => setKelas(e.target.value)} className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="7">Kelas 7</option>
              <option value="8">Kelas 8</option>
              <option value="9">Kelas 9</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Semester</span>
            <select value={semester} onChange={(e) => setSemester(e.target.value)} className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Jumlah Soal</span>
            <input
              type="number"
              min={3}
              max={25}
              value={jumlahSoal}
              onChange={(e) => setJumlahSoal(Math.max(3, Math.min(25, Number(e.target.value) || 10)))}
              className="mt-1.5 w-full min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
            />
          </label>
        </div>

        {/* Materi / Topik Picker (From AI Saved Docs or Manual) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6">
            <MateriFieldWithPicker
              documents={documents}
              kelas={kelas}
              value={topik}
              onChange={setTopik}
              label="Materi / Topik Soal (Hasil AI atau Input Manual)"
              placeholder="Contoh: Narrative Text & Past Tense"
            />
          </div>
          <label className="block lg:col-span-3">
            <span className="text-xs font-semibold text-slate-700">Tingkat Kesulitan</span>
            <select value={levelKognitif} onChange={(e) => setLevelKognitif(e.target.value)} className="mt-2 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="LOTS (C1–C2 Dasar)">Dasar (C1–C2)</option>
              <option value="Sedang (C2–C4 Aplikasi & Analisis)">Menengah (C2–C4)</option>
              <option value="Campuran C1–C6 (Proporsional HOTS)">Campuran C1–C6 (HOTS)</option>
              <option value="Dominan HOTS (C4–C6 Evaluasi & Kreasi)">Dominan HOTS (C4–C6)</option>
            </select>
          </label>
          <label className="block lg:col-span-3">
            <span className="text-xs font-semibold text-slate-700">Waktu Pengerjaan</span>
            <input
              type="text"
              value={waktuPengerjaan}
              onChange={(e) => setWaktuPengerjaan(e.target.value)}
              className="mt-2 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>
        </div>

        {/* TP Picker (From Saved ATP/KKTP/Modul/LKPD or Manual) */}
        <TpFieldWithPicker
          documents={documents}
          kelas={kelas}
          selectedTps={selectedTps}
          onChangeTps={setSelectedTps}
          label="Tujuan Pembelajaran (TP) yang Diujikan"
        />

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pt-1">
          <div>
            <span className="text-xs font-semibold text-slate-700 block mb-2">
              Tipe Soal (Pilih satu atau lebih)
            </span>
            <div className="flex flex-wrap gap-2">
              {TIPE_SOAL_LIST.map((t) => {
                const active = tipeSoal.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTipe(t)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowPromptModal(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold rounded-lg border border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileCode2 className="w-4 h-4" />
              Lihat Prompt
            </button>
            <button
              type="button"
              onClick={handleStartManual}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 bg-white text-[#0f1f4b] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <PenLine className="w-4 h-4" />
              Isi Sendiri (Manual)
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-300" />}
              {loading ? 'Menyusun Paket Soal...' : 'Generate Soal dengan AI'}
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </form>

      {data && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
              {[
                { id: 'siswa', label: 'Lembar Soal Siswa' },
                { id: 'kisi', label: 'Kisi-Kisi' },
                { id: 'kunci', label: 'Kunci & Skor' },
                { id: 'naskah', label: 'Naskah Guru' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as SoalTab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === tab.id
                      ? tab.id === 'siswa'
                        ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                        : 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('siswa');
                  window.setTimeout(() => printElementDocument(false), 80);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Lembar Siswa
              </button>
              <button
                type="button"
                onClick={handleAddQuestionRow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-indigo-200 bg-indigo-50/60 text-[#0f1f4b] hover:bg-indigo-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Soal Manual
              </button>
            </div>
          </div>

          {isStudentMode && (
            <div className="no-print rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
              <strong>Mode Lembar Soal Siswa:</strong> Kisi-kisi, kunci jawaban, pembahasan, dan label skor disembunyikan. Lembar ini siap langsung dicetak atau diunduh Word dan dibagikan ke siswa.
            </div>
          )}

          <div className="a4-sheet p-5 sm:p-10 print-container">
            <DocActionBar
              onSave={handleSaveChanges}
              savedLabel={savedMsg || undefined}
              onCopy={handleCopy}
              onPrint={() => printElementDocument(false)}
              onExportWord={() => {
                const slug = data.jenisAsesmen.replace(/\s+/g, '_');
                if (activeTab === 'siswa') {
                  exportHtmlToWord(`Lembar_Soal_Siswa_${data.kelas}_${slug}`, buildStudentWordBody(data), profile);
                } else if (activeTab === 'kisi') {
                  exportHtmlToWord(`Kisi_Kisi_Soal_${data.kelas}_${slug}`, buildKisiWordBody(data), profile);
                } else if (activeTab === 'kunci') {
                  exportHtmlToWord(`Kunci_Jawaban_Skor_${data.kelas}_${slug}`, buildKunciWordBody(data), profile);
                } else {
                  exportHtmlToWord(`Paket_Soal_${data.kelas}_${slug}`, buildWordBody(data), profile);
                }
              }}
              onExportCsv={handleExportCsv}
              csvLabel="Export Kisi-Kisi (.csv)"
            />

            <Letterhead profile={profile} />

            <div className="mb-6">
              <h2
                contentEditable
                suppressContentEditableWarning
                onBlur={(e) => setData({ ...data, judul: e.currentTarget.textContent || data.judul })}
                className="doc-editable text-center text-base sm:text-lg font-bold uppercase text-slate-950"
              >
                {data.judul}
              </h2>
              {isStudentMode ? (
                <>
                  <p className="text-center font-sans text-xs text-slate-700 mt-1">
                    {data.jenisAsesmen} · Mata Pelajaran: Bahasa Inggris · Kelas {data.kelas} / Semester {data.semester} · Waktu: {data.waktuPengerjaan}
                  </p>
                  <table className="w-full border-collapse border border-slate-500 font-sans text-xs text-slate-900 mt-3">
                    <tbody>
                      <tr>
                        <td className="border border-slate-500 px-3 py-2 w-[45%]">
                          <strong>Nama Lengkap:</strong> .......................................
                        </td>
                        <td className="border border-slate-500 px-3 py-2 w-[28%]">
                          <strong>Kelas / Absen:</strong> {data.kelas} / .......
                        </td>
                        <td className="border border-slate-500 px-3 py-2 w-[27%]">
                          <strong>Hari / Tgl:</strong> ...................
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={2} className="border border-slate-500 px-3 py-2">
                          <strong>No. Peserta:</strong> ................................................
                        </td>
                        <td className="border border-slate-500 px-3 py-2">
                          <strong>Nilai:</strong> ...................
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </>
              ) : (
                <div className="mt-3 border-t border-b border-slate-300 py-2 px-1 font-sans text-xs text-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1">
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">Nama Guru</span>
                    <span className="font-semibold text-slate-950">: {profile.namaGuru || '-'}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">Jenis Asesmen</span>
                    <span>: {data.jenisAsesmen}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">NIP</span>
                    <span className="font-mono tabular-nums">: {profile.nipGuru || '-'}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">Kelas / Semester</span>
                    <span>: Kelas {data.kelas} / {data.semester}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">Mata Pelajaran</span>
                    <span>: Bahasa Inggris</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">Waktu / TA</span>
                    <span className="font-mono tabular-nums">: {data.waktuPengerjaan} · {profile.tahunAjaran}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-8 text-[12.5px] leading-relaxed">
              {/* Kisi-kisi */}
              {showKisi && (
                <section>
                  <h3 className="text-sm font-bold text-slate-900 font-sans mb-2">A. Kisi-Kisi Soal</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-400 text-[11.5px] min-w-[680px]">
                      <thead>
                        <tr className="bg-slate-100 font-sans text-[11px]">
                          <th className="border border-slate-400 px-2 py-1.5 text-center w-9">No</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-left">Tujuan Pembelajaran</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-left w-28">Materi</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-left">Indikator Soal</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-center w-14">Level</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-left w-24">Bentuk</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-center w-12">Soal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.kisiKisi.map((k, idx) => (
                          <tr key={idx}>
                            <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">{k.no}</td>
                            <td
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => {
                                const next = [...data.kisiKisi];
                                next[idx] = { ...next[idx], tujuanPembelajaran: e.currentTarget.textContent || '' };
                                setData({ ...data, kisiKisi: next });
                              }}
                              className="doc-editable border border-slate-400 px-2 py-1.5 align-top"
                            >
                              {k.tujuanPembelajaran}
                            </td>
                            <td
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => {
                                const next = [...data.kisiKisi];
                                next[idx] = { ...next[idx], materi: e.currentTarget.textContent || '' };
                                setData({ ...data, kisiKisi: next });
                              }}
                              className="doc-editable border border-slate-400 px-2 py-1.5 align-top"
                            >
                              {k.materi}
                            </td>
                            <td
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => {
                                const next = [...data.kisiKisi];
                                next[idx] = { ...next[idx], indikatorSoal: e.currentTarget.textContent || '' };
                                setData({ ...data, kisiKisi: next });
                              }}
                              className="doc-editable border border-slate-400 px-2 py-1.5 align-top"
                            >
                              {k.indikatorSoal}
                            </td>
                            <td className="border border-slate-400 px-2 py-1.5 text-center font-mono text-xs">{k.levelKognitif}</td>
                            <td className="border border-slate-400 px-2 py-1.5 text-xs">{k.bentukSoal}</td>
                            <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">{k.noSoal}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Naskah Soal */}
              {showNaskah && (
                <section className={activeTab === 'semua' ? 'print-page-break' : ''}>
                  {!isStudentMode && (
                    <h3 className="text-sm font-bold text-slate-900 font-sans mb-2">B. Naskah Soal</h3>
                  )}
                  <div className="border border-slate-300 rounded p-3 mb-4 text-xs bg-slate-50/70">
                    <div className="font-semibold font-sans mb-1">Petunjuk Pengerjaan:</div>
                    <ol className="list-decimal pl-5 space-y-0.5">
                      {data.petunjukUmum.map((p, i) => (
                        <li key={i}>{p}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="space-y-5">
                    {data.soal.map((s, idx) => (
                      <div key={idx} className="print-avoid-break">
                        {s.stimulus && (
                          <div
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => {
                              const next = [...data.soal];
                              next[idx] = { ...next[idx], stimulus: e.currentTarget.textContent || '' };
                              setData({ ...data, soal: next });
                            }}
                            className="doc-editable mb-2 p-3 border border-slate-300 bg-slate-50/80 rounded text-[12.5px] whitespace-pre-line leading-relaxed"
                          >
                            {s.stimulus}
                          </div>
                        )}
                        <div className="flex items-start gap-2">
                          <span className="font-bold font-mono tabular-nums shrink-0">{s.no}.</span>
                          <div className="flex-1 min-w-0">
                            <p
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => {
                                const next = [...data.soal];
                                next[idx] = { ...next[idx], pertanyaan: e.currentTarget.textContent || '' };
                                setData({ ...data, soal: next });
                              }}
                              className="doc-editable font-medium text-slate-950"
                            >
                              {s.pertanyaan}
                            </p>
                            {!isStudentMode && (
                              <div className="no-print flex flex-wrap items-center gap-3 text-[11px] font-sans text-slate-500 mt-0.5">
                                <span>{s.tipe} · {s.levelKognitif} · Skor {s.skor}</span>
                                {data.soal.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteQuestion(idx)}
                                    className="inline-flex items-center gap-1 text-red-600 hover:underline cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    Hapus
                                  </button>
                                )}
                              </div>
                            )}
                            {s.opsi.length > 0 && (
                              <ul className="mt-1.5 space-y-1 pl-1">
                                {s.opsi.map((opt, oIdx) => (
                                  <li
                                    key={oIdx}
                                    contentEditable
                                    suppressContentEditableWarning
                                    onBlur={(e) => {
                                      const next = [...data.soal];
                                      const nextOpsi = [...next[idx].opsi];
                                      nextOpsi[oIdx] = e.currentTarget.textContent || '';
                                      next[idx] = { ...next[idx], opsi: nextOpsi };
                                      setData({ ...data, soal: next });
                                    }}
                                    className="doc-editable text-[12.5px]"
                                  >
                                    {opt}
                                  </li>
                                ))}
                              </ul>
                            )}
                            {s.opsi.length === 0 && (
                              <div className="mt-2 space-y-2">
                                <div className="border-b border-dotted border-slate-400 h-4" />
                                <div className="border-b border-dotted border-slate-400 h-4" />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Kunci Jawaban & Pedoman Penskoran */}
              {showKunci && (
                <section className={activeTab === 'semua' ? 'print-page-break' : ''}>
                  <h3 className="text-sm font-bold text-slate-900 font-sans mb-2">
                    C. Kunci Jawaban, Pembahasan &amp; Pedoman Penskoran
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse border border-slate-400 text-[12px] min-w-[600px]">
                      <thead>
                        <tr className="bg-slate-100 font-sans text-xs">
                          <th className="border border-slate-400 px-2 py-1.5 text-center w-10">No</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-left w-24">Tipe</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-left w-36">Kunci Jawaban</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-center w-14">Skor</th>
                          <th className="border border-slate-400 px-2 py-1.5 text-left">Pembahasan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.soal.map((s, idx) => (
                          <tr key={idx}>
                            <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">{s.no}</td>
                            <td className="border border-slate-400 px-2 py-1.5 text-xs">{s.tipe}</td>
                            <td
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => {
                                const next = [...data.soal];
                                next[idx] = { ...next[idx], kunci: e.currentTarget.textContent || '' };
                                setData({ ...data, soal: next });
                              }}
                              className="doc-editable border border-slate-400 px-2 py-1.5 font-semibold"
                            >
                              {s.kunci}
                            </td>
                            <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">{s.skor}</td>
                            <td
                              contentEditable
                              suppressContentEditableWarning
                              onBlur={(e) => {
                                const next = [...data.soal];
                                next[idx] = { ...next[idx], pembahasan: e.currentTarget.textContent || '' };
                                setData({ ...data, soal: next });
                              }}
                              className="doc-editable border border-slate-400 px-2 py-1.5"
                            >
                              {s.pembahasan}
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-50 font-semibold font-sans text-xs">
                          <td colSpan={3} className="border border-slate-400 px-2 py-1.5 text-right">Total Skor Maksimal</td>
                          <td className="border border-slate-400 px-2 py-1.5 text-center font-mono tabular-nums">
                            {data.soal.reduce((acc, s) => acc + (Number(s.skor) || 0), 0)}
                          </td>
                          <td className="border border-slate-400 px-2 py-1.5" />
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-3 p-3.5 border border-slate-300 bg-slate-50 rounded text-xs leading-relaxed">
                    <div className="font-semibold font-sans mb-1">Pedoman Penskoran:</div>
                    <p
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={(e) => setData({ ...data, pedomanPenskoran: e.currentTarget.textContent || '' })}
                      className="doc-editable"
                    >
                      {data.pedomanPenskoran}
                    </p>
                  </div>
                </section>
              )}
            </div>

            {!isStudentMode && <SignatureBlock profile={profile} />}
          </div>
        </div>
      )}

      <QuickPromptModal
        open={showPromptModal}
        title="Prompt Gemini — Paket Soal & Kisi-Kisi"
        initialPrompt={buildSoalPrompt({
          jenisAsesmen,
          kelas,
          semester,
          topik,
          jumlahSoal,
          levelKognitif,
          tipeSoal,
          waktuPengerjaan,
          tujuanPembelajaran: selectedTps,
          profile,
        })}
        profile={profile}
        downloadName={`Prompt_Soal_${jenisAsesmen}_Kls_${kelas}`}
        onClose={() => setShowPromptModal(false)}
        onSaveToArchive={(editedPrompt) => {
          onSaveDocument({
            id: `prompt_${Date.now()}`,
            category: 'prompt',
            title: `Prompt Soal — ${topik || jenisAsesmen}`,
            subtitle: `Soal & Kisi-Kisi · Kelas ${kelas} · ${jumlahSoal} soal`,
            kelas,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            data: {
              jenis: 'soal',
              judul: `Prompt Soal — ${topik || jenisAsesmen}`,
              kelas,
              semester,
              topik,
              promptText: editedPrompt,
            },
          });
        }}
      />
        </>
      )}
    </div>
  );
}
