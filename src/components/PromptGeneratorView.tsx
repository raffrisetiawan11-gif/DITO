import React, { useEffect, useMemo, useState } from 'react';
import { useDocumentAutoSave } from '../utils/useAutoSave';
import {
  Sparkles,
  Copy,
  Check,
  Save,
  RotateCcw,
  BookOpen,
  ClipboardList,
  FilePenLine,
  Table2,
  Languages,
  Award,
  Wand2,
  FileText,
  FileDown,
  ExternalLink,
} from 'lucide-react';
import type {
  PromptTemplateType,
  SavedDocument,
  SavedPromptData,
  SchoolProfile,
} from '../types';
import {
  PROMPT_TYPE_META,
  buildEditingPrompt,
  buildLkpdPrompt,
  buildModulPrompt,
  buildPerangkatPrompt,
  buildRubrikPrompt,
  buildSoalPrompt,
  buildVocabPrompt,
} from '../utils/promptBuilder';
import { copyPlainText, exportPromptToPdf, exportPromptToWord } from '../utils/exporters';
import { MateriFieldWithPicker, TpFieldWithPicker } from './SavedSourcePicker';
import { normalizeKelas } from '../utils/docPickers';

const GEMINI_APP_URL = 'https://gemini.google.com/app';

const TYPE_ICONS: Record<PromptTemplateType, React.ComponentType<{ className?: string }>> = {
  modul: BookOpen,
  soal: ClipboardList,
  lkpd: FilePenLine,
  perangkat: Table2,
  vocab: Languages,
  rubrik: Award,
  editing: Wand2,
};

const QUICK_EDIT_CHIPS = [
  'Sederhanakan kosakata agar sesuai kemampuan siswa SMP reguler.',
  'Tambahkan versi bilingual (Bahasa Inggris - Indonesia) pada instruksi.',
  'Perbanyak soal bernalar kritis / HOTS (C4–C6).',
  'Sajikan dalam tabel markdown yang rapi agar mudah dipindah ke Word.',
  'Sertakan kunci jawaban dan pembahasan singkat.',
  'Tambahkan ice breaking singkat dan pertanyaan refleksi siswa.',
];

const GENRE_OPTIONS = [
  'Descriptive Text',
  'Procedure Text',
  'Recount Text',
  'Narrative Text',
  'Report Text',
  'Announcement & Short Functional Text',
  'Greeting Card & Invitation',
  'Personal Letter / Message',
];

const PENDEKATAN_OPTIONS = [
  'Pembelajaran Mendalam (Deep Learning)',
  'Pendekatan Berbasis STEM',
];

const TIPE_SOAL_LIST = ['Pilihan Ganda', 'PG Kompleks', 'Menjodohkan', 'Isian Singkat', 'Esai'];

interface PromptGeneratorViewProps {
  profile: SchoolProfile;
  documents: SavedDocument[];
  initialDoc?: SavedDocument | null;
  onSaveDocument: (doc: SavedDocument) => void;
}

export function PromptGeneratorView({
  profile,
  documents,
  initialDoc,
  onSaveDocument,
}: PromptGeneratorViewProps) {
  const [jenis, setJenis] = useState<PromptTemplateType>('modul');
  const [kelas, setKelas] = useState('8');
  const [semester, setSemester] = useState('Ganjil');
  const [topik, setTopik] = useState('Recount Text — My Unforgettable Holiday');
  const [selectedTps, setSelectedTps] = useState<string[]>([]);
  const [catatanTambahan, setCatatanTambahan] = useState('');

  // Modul options
  const [genre, setGenre] = useState('Recount Text');
  const [jumlahPertemuan, setJumlahPertemuan] = useState(2);
  const [durasiPerPertemuan, setDurasiPerPertemuan] = useState('2 x 40 menit');
  const [materiTerkait, setMateriTerkait] = useState('');
  const [pendekatan, setPendekatan] = useState(PENDEKATAN_OPTIONS[0]);
  const [integrasiSsk, setIntegrasiSsk] = useState(false);
  const [temaSsk, setTemaSsk] = useState('Dinamika & Kependudukan Dasar');
  const [selectedLkpdId, setSelectedLkpdId] = useState('');

  // Soal options
  const [jenisAsesmen, setJenisAsesmen] = useState('Sumatif Tengah Semester (STS)');
  const [jumlahSoal, setJumlahSoal] = useState(10);
  const [levelKognitif, setLevelKognitif] = useState('Campuran C1–C6 (Proporsional HOTS)');
  const [tipeSoal, setTipeSoal] = useState<string[]>(['Pilihan Ganda', 'Esai']);

  // LKPD options
  const [bahasa, setBahasa] = useState('Bilingual (Inggris - Indonesia)');
  const [jenisAktivitas, setJenisAktivitas] = useState('Roleplay & Reading Comprehension');

  // Perangkat options
  const [fokusBagian, setFokusBagian] = useState('Semua (CP, Pekan Efektif, ATP, Prota, Promes & KKTP)');
  const [jpPerPekan, setJpPerPekan] = useState(4);

  // Vocab options
  const [cefrLevel, setCefrLevel] = useState('A2');
  const [jumlahKosakata, setJumlahKosakata] = useState(15);

  // Rubrik options
  const [skill, setSkill] = useState('Speaking');

  // Editing options
  const [jenisDokumenEdit, setJenisDokumenEdit] = useState('Modul Ajar / Soal');
  const [tujuanRevisi, setTujuanRevisi] = useState(
    'Sesuaikan tingkat bahasa untuk siswa SMP reguler, perbaiki grammar, dan buat instruksi lebih jelas.',
  );
  const [drafTeks, setDrafTeks] = useState('');

  // Output editor state
  const [promptText, setPromptText] = useState('');
  const [manualEdited, setManualEdited] = useState(false);
  const [copied, setCopied] = useState(false);
  const [geminiHint, setGeminiHint] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [docId, setDocId] = useState<string | null>(null);

  const classLkpdDocs = useMemo(
    () =>
      documents.filter(
        (d) => d.category === 'lkpd' && normalizeKelas(d.kelas) === normalizeKelas(kelas),
      ),
    [documents, kelas],
  );

  const generatedTemplate = useMemo(() => {
    switch (jenis) {
      case 'modul': {
        const pickedLkpd = classLkpdDocs.find((d) => d.id === selectedLkpdId);
        return buildModulPrompt({
          kelas,
          semester,
          genre,
          topik,
          jumlahPertemuan,
          durasiPerPertemuan,
          materiTerkait,
          tujuanPembelajaran: selectedTps,
          pendekatanPembelajaran: pendekatan,
          integrasiSsk,
          temaSsk: integrasiSsk ? temaSsk : undefined,
          lkpdList: pickedLkpd ? [pickedLkpd.title] : undefined,
          catatanTambahan,
          profile,
        });
      }
      case 'soal':
        return buildSoalPrompt({
          jenisAsesmen,
          kelas,
          semester,
          topik,
          jumlahSoal,
          levelKognitif,
          tipeSoal,
          tujuanPembelajaran: selectedTps,
          catatanTambahan,
          profile,
        });
      case 'lkpd':
        return buildLkpdPrompt({
          kelas,
          semester,
          topik,
          bahasa,
          jenisAktivitas,
          tujuanPembelajaran: selectedTps,
          catatanTambahan,
          profile,
        });
      case 'perangkat':
        return buildPerangkatPrompt({
          kelas,
          tahunAjaran: profile.tahunAjaran,
          jpPerPekan,
          fokusBagian,
          catatanTambahan,
          profile,
        });
      case 'vocab':
        return buildVocabPrompt({
          kelas,
          topik,
          cefrLevel,
          jumlahKosakata,
          catatanTambahan,
          profile,
        });
      case 'rubrik':
        return buildRubrikPrompt({
          kelas,
          skill,
          judulTugas: topik,
          catatanTambahan,
          profile,
        });
      case 'editing':
        return buildEditingPrompt({
          kelas,
          jenisDokumen: jenisDokumenEdit,
          tujuanRevisi,
          drafTeks,
          catatanTambahan,
          profile,
        });
    }
  }, [
    jenis,
    kelas,
    semester,
    genre,
    topik,
    jumlahPertemuan,
    durasiPerPertemuan,
    materiTerkait,
    selectedTps,
    pendekatan,
    integrasiSsk,
    temaSsk,
    selectedLkpdId,
    classLkpdDocs,
    jenisAsesmen,
    jumlahSoal,
    levelKognitif,
    tipeSoal,
    bahasa,
    jenisAktivitas,
    profile,
    jpPerPekan,
    fokusBagian,
    cefrLevel,
    jumlahKosakata,
    skill,
    jenisDokumenEdit,
    tujuanRevisi,
    drafTeks,
    catatanTambahan,
  ]);

  useEffect(() => {
    if (!manualEdited) {
      setPromptText(generatedTemplate);
    }
  }, [generatedTemplate, manualEdited]);

  useEffect(() => {
    if (initialDoc && initialDoc.category === 'prompt') {
      const d = initialDoc.data as SavedPromptData;
      setJenis(d.jenis || 'modul');
      setKelas(d.kelas || '8');
      setSemester(d.semester || 'Ganjil');
      setTopik(d.topik || '');
      setCatatanTambahan(d.catatan || '');
      setPromptText(d.promptText || '');
      setManualEdited(true);
      setDocId(initialDoc.id);
    }
  }, [initialDoc]);

  const toggleTipeSoal = (t: string) => {
    setTipeSoal((prev) =>
      prev.includes(t)
        ? prev.length > 1
          ? prev.filter((x) => x !== t)
          : prev
        : [...prev, t],
    );
  };

  const handleResetPrompt = () => {
    setManualEdited(false);
    setPromptText(generatedTemplate);
  };

  const handleAppendChip = (chip: string) => {
    setManualEdited(true);
    setPromptText((prev) => `${prev.trim()}\n- ${chip}`);
  };

  const currentMeta = PROMPT_TYPE_META.find((m) => m.id === jenis);
  const promptTitle = `Prompt ${currentMeta?.label || jenis} — ${topik || `Kelas ${kelas}`}`;
  const baseFileName = `Prompt_${jenis}_Kls_${kelas}_${topik || 'DITO'}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'Prompt_DITO';

  const handleCopy = async () => {
    await copyPlainText(promptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2400);
  };

  const handleOpenGemini = () => {
    void copyPlainText(promptText);
    setCopied(true);
    setGeminiHint(true);
    setTimeout(() => setCopied(false), 2400);
    setTimeout(() => setGeminiHint(false), 6000);
  };

  const handleDownloadWord = () => {
    exportPromptToWord(`${baseFileName}.doc`, promptTitle, promptText, profile);
  };

  const handleDownloadPdf = () => {
    exportPromptToPdf(`${baseFileName}.pdf`, promptTitle, promptText, profile);
  };

  const handleSave = () => {
    const id = docId || `prompt_${Date.now()}`;
    setDocId(id);
    const meta = PROMPT_TYPE_META.find((m) => m.id === jenis);
    const data: SavedPromptData = {
      jenis,
      judul: `Prompt ${meta?.label || jenis} — ${topik || `Kelas ${kelas}`}`,
      kelas,
      semester,
      topik,
      promptText,
      catatan: catatanTambahan,
    };
    onSaveDocument({
      id,
      category: 'prompt',
      title: data.judul,
      subtitle: `${meta?.label || jenis} · Kelas ${kelas} · Siap salin ke Gemini`,
      kelas,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data,
    });
    setSavedMsg('Prompt tersimpan ke arsip akun Anda.');
    setTimeout(() => setSavedMsg(''), 2600);
  };

  useDocumentAutoSave(
    Boolean(docId || (manualEdited && promptText.trim())),
    docId || (manualEdited && promptText.trim())
      ? JSON.stringify({ docId, jenis, kelas, semester, topik, promptText, catatanTambahan })
      : null,
    () => {
      if (!promptText.trim()) return;
      const id = docId || `prompt_${Date.now()}`;
      setDocId(id);
      const meta = PROMPT_TYPE_META.find((m) => m.id === jenis);
      const data: SavedPromptData = {
        jenis,
        judul: `Prompt ${meta?.label || jenis} — ${topik || `Kelas ${kelas}`}`,
        kelas,
        semester,
        topik,
        promptText,
        catatan: catatanTambahan,
      };
      onSaveDocument({
        id,
        category: 'prompt',
        title: data.judul,
        subtitle: `${meta?.label || jenis} · Kelas ${kelas} · Siap salin ke Gemini`,
        kelas,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        data,
      });
      setSavedMsg('Tersimpan otomatis.');
      setTimeout(() => setSavedMsg(''), 2200);
    },
    900,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Generator Prompt untuk Gemini
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Susun prompt siap pakai untuk Modul Ajar, Soal, LKPD, Perangkat Tahunan, atau revisi draf. Edit teksnya sesuka hati, lalu salin dan tempel langsung ke Gemini.
        </p>
      </div>

      {/* Category Picker */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
        {PROMPT_TYPE_META.map((item) => {
          const Icon = TYPE_ICONS[item.id];
          const active = jenis === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setJenis(item.id);
                setManualEdited(false);
                setDocId(null);
              }}
              className={`rounded-xl border p-3 text-left transition-all cursor-pointer flex flex-col gap-2 ${
                active
                  ? 'border-[#0f1f4b] bg-[#0c1a3f] text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/30'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-lg flex items-center justify-center bg-gradient-to-br ${item.color} text-white shadow-xs`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <div>
                <div className="text-xs font-bold leading-tight">{item.label}</div>
                <div className={`text-[10.5px] leading-snug mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                  {item.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Form Inputs */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-2xs">
          <div className="text-xs font-bold uppercase tracking-wider text-[#0f1f4b]">
            1. Pengaturan Isi Prompt
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Kelas</span>
              <select
                value={kelas}
                onChange={(e) => setKelas(e.target.value)}
                className="mt-1 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="7">Kelas 7</option>
                <option value="8">Kelas 8</option>
                <option value="9">Kelas 9</option>
              </select>
            </label>
            {jenis !== 'perangkat' && jenis !== 'vocab' && jenis !== 'editing' && (
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Semester</span>
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="mt-1 w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </label>
            )}
          </div>

          {jenis !== 'perangkat' && jenis !== 'editing' && (
            <MateriFieldWithPicker
              documents={documents}
              kelas={kelas}
              value={topik}
              onChange={setTopik}
              label={jenis === 'rubrik' ? 'Judul Tugas / Proyek' : 'Topik / Materi'}
              placeholder="Tulis topik atau pilih dari arsip Kelas aktif..."
            />
          )}

          {(jenis === 'modul' || jenis === 'soal' || jenis === 'lkpd') && (
            <TpFieldWithPicker
              documents={documents}
              kelas={kelas}
              selectedTps={selectedTps}
              onChangeTps={setSelectedTps}
              label="Tujuan Pembelajaran (TP) — Opsional"
            />
          )}

          {jenis === 'modul' && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Genre Teks</span>
                  <select value={genre} onChange={(e) => setGenre(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                    {GENRE_OPTIONS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Jumlah Pertemuan</span>
                  <select value={jumlahPertemuan} onChange={(e) => setJumlahPertemuan(Number(e.target.value))} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                    {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} Pertemuan</option>)}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Durasi/Pertemuan</span>
                  <input type="text" value={durasiPerPertemuan} onChange={(e) => setDurasiPerPertemuan(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Pendekatan</span>
                  <select value={pendekatan} onChange={(e) => setPendekatan(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                    {PENDEKATAN_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Materi Terkait Lebih Luas</span>
                <textarea rows={2} value={materiTerkait} onChange={(e) => setMateriTerkait(e.target.value)} placeholder="Kosakata, grammar, teks autentik, media..." className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">LKPD Arsip Kls {kelas} ({classLkpdDocs.length})</span>
                <select value={selectedLkpdId} onChange={(e) => setSelectedLkpdId(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="">Otomatis / Tidak pilih LKPD tertentu</option>
                  {classLkpdDocs.map((ld) => <option key={ld.id} value={ld.id}>{ld.title}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-emerald-900 cursor-pointer">
                <input type="checkbox" checked={integrasiSsk} onChange={(e) => setIntegrasiSsk(e.target.checked)} className="accent-emerald-700 w-4 h-4" />
                Integrasikan SSK (Sekolah Siaga Kependudukan)
              </label>
              {integrasiSsk && (
                <input type="text" value={temaSsk} onChange={(e) => setTemaSsk(e.target.value)} placeholder="Tema SSK..." className="w-full px-3 py-1.5 text-xs border border-emerald-300 rounded-lg bg-emerald-50/40" />
              )}
            </div>
          )}

          {jenis === 'soal' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Jenis Asesmen</span>
                  <select value={jenisAsesmen} onChange={(e) => setJenisAsesmen(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                    <option value="Formatif">Formatif</option>
                    <option value="Sumatif Harian">Sumatif Harian</option>
                    <option value="Sumatif Tengah Semester (STS)">STS</option>
                    <option value="Sumatif Akhir Semester (SAS)">SAS</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Jumlah Soal</span>
                  <input type="number" min={3} max={40} value={jumlahSoal} onChange={(e) => setJumlahSoal(Number(e.target.value) || 10)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Tingkat Kognitif</span>
                <select value={levelKognitif} onChange={(e) => setLevelKognitif(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="LOTS (C1–C2 Dasar)">Dasar (C1–C2)</option>
                  <option value="Sedang (C2–C4 Aplikasi & Analisis)">Menengah (C2–C4)</option>
                  <option value="Campuran C1–C6 (Proporsional HOTS)">Campuran C1–C6 (HOTS)</option>
                  <option value="Dominan HOTS (C4–C6 Evaluasi & Kreasi)">Dominan HOTS (C4–C6)</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {TIPE_SOAL_LIST.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTipeSoal(t)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                      tipeSoal.includes(t)
                        ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                        : 'bg-white text-slate-600 border-slate-300'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}

          {jenis === 'lkpd' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Bahasa</span>
                <select value={bahasa} onChange={(e) => setBahasa(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="Bilingual (Inggris - Indonesia)">Bilingual</option>
                  <option value="Full English (Bahasa Inggris)">Full English</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Aktivitas</span>
                <input type="text" value={jenisAktivitas} onChange={(e) => setJenisAktivitas(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
              </label>
            </div>
          )}

          {jenis === 'perangkat' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block sm:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Fokus Bagian</span>
                <input type="text" value={fokusBagian} onChange={(e) => setFokusBagian(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">JP per Pekan</span>
                <input type="number" min={2} max={8} value={jpPerPekan} onChange={(e) => setJpPerPekan(Number(e.target.value) || 4)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
              </label>
            </div>
          )}

          {jenis === 'vocab' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Level CEFR</span>
                <select value={cefrLevel} onChange={(e) => setCefrLevel(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="A1">A1 (Dasar)</option>
                  <option value="A2">A2 (Pra-Menengah)</option>
                  <option value="B1">B1 (Menengah)</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Jumlah Kata</span>
                <input type="number" min={5} max={40} value={jumlahKosakata} onChange={(e) => setJumlahKosakata(Number(e.target.value) || 15)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg" />
              </label>
            </div>
          )}

          {jenis === 'rubrik' && (
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">Keterampilan</span>
              <select value={skill} onChange={(e) => setSkill(e.target.value)} className="mt-1 w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                <option value="Speaking">Speaking (Berbicara)</option>
                <option value="Writing">Writing (Menulis)</option>
                <option value="Reading">Reading (Membaca)</option>
                <option value="Listening">Listening (Menyimak)</option>
              </select>
            </label>
          )}

          {jenis === 'editing' && (
            <div className="space-y-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Jenis Dokumen yang Direvisi</span>
                <input type="text" value={jenisDokumenEdit} onChange={(e) => setJenisDokumenEdit(e.target.value)} className="mt-1 w-full min-h-[38px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Tujuan Revisi</span>
                <textarea rows={2} value={tujuanRevisi} onChange={(e) => setTujuanRevisi(e.target.value)} className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Tempel Draf Asli di Sini</span>
                <textarea rows={4} value={drafTeks} onChange={(e) => setDrafTeks(e.target.value)} placeholder="Tempel hasil generate yang ingin diedit/disempurnakan..." className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono" />
              </label>
            </div>
          )}

          <label className="block pt-1">
            <span className="text-xs font-semibold text-slate-700">Catatan / Permintaan Khusus (Opsional)</span>
            <textarea
              rows={2}
              value={catatanTambahan}
              onChange={(e) => setCatatanTambahan(e.target.value)}
              placeholder="Contoh: Gunakan konteks kearifan lokal Jember, batasi panjang teks 120 kata..."
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </label>
        </div>

        {/* Right: Editable Prompt Preview & Copy */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 bg-gradient-to-r from-[#0c1a3f] to-[#1e3a8a] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span className="text-xs font-bold uppercase tracking-wider">
                2. Prompt Siap Edit &amp; Salin ke Gemini
              </span>
            </div>
            {manualEdited && (
              <button
                type="button"
                onClick={handleResetPrompt}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-[11px] font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset dari Form
              </button>
            )}
          </div>

          <div className="p-5 space-y-3">
            <div>
              <span className="text-[11px] font-semibold text-slate-600 block mb-1.5">
                Tambahkan instruksi editing cepat:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_EDIT_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleAppendChip(chip)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-indigo-200 bg-indigo-50/60 text-indigo-800 hover:bg-indigo-100 cursor-pointer text-left"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              value={promptText}
              onChange={(e) => {
                setManualEdited(true);
                setPromptText(e.target.value);
              }}
              rows={18}
              className="w-full p-4 text-xs sm:text-[13px] font-mono leading-relaxed border border-slate-300 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />

            <div className="flex flex-col gap-3 pt-1">
              <div className="text-[11px] text-slate-500">
                {promptText.length} karakter · {savedMsg ? <span className="text-emerald-700 font-semibold">{savedMsg}</span> : 'Bebas diedit sebelum diunduh atau disalin'}
              </div>
              {geminiHint && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                  Prompt sudah otomatis disalin! Di tab Google Gemini AI, tekan{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-white border border-emerald-300 font-mono text-[11px]">
                    Ctrl + V
                  </kbd>{' '}
                  (atau tempel) lalu kirim.
                </div>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#0f1f4b] hover:bg-slate-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={handleDownloadWord}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  Unduh Word
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100 cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  Unduh PDF
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                    copied
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 text-white hover:bg-slate-900'
                  }`}
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4 text-amber-300" />}
                  {copied ? 'Tersalin!' : 'Salin Prompt'}
                </button>
                <a
                  href={GEMINI_APP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleOpenGemini}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4 text-amber-300" />
                  Salin &amp; Buka Gemini AI
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
