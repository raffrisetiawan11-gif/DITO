import React, { useEffect, useMemo, useState } from 'react';
import { useDocumentAutoSave } from '../utils/useAutoSave';
import { parseApiJsonResponse } from '../utils/apiResponse';
import {
  Loader2,
  Sparkles,
  AlertCircle,
  Eye,
  EyeOff,
  PenLine,
  Check,
  Plus,
  Trash2,
  FileCode2,
  Printer,
} from 'lucide-react';
import type { LkpdData, SavedDocument, SchoolProfile } from '../types';
import { Letterhead, SignatureBlock } from './Letterhead';
import { DocActionBar } from './DocActionBar';
import { copyPlainText, exportHtmlToWord, exportRowsToCsv, printElementDocument } from '../utils/exporters';
import { MateriFieldWithPicker, TpFieldWithPicker } from './SavedSourcePicker';
import { InlinePromptPanel } from './InlinePromptPanel';
import { buildLkpdPrompt } from '../utils/promptBuilder';

interface LkpdGeneratorViewProps {
  profile: SchoolProfile;
  documents: SavedDocument[];
  initialDoc?: SavedDocument | null;
  onSaveDocument: (doc: SavedDocument) => void;
  embedded?: boolean;
}

export function LkpdGeneratorView({
  profile,
  documents,
  initialDoc,
  onSaveDocument,
  embedded = false,
}: LkpdGeneratorViewProps) {
  const [kelas, setKelas] = useState('8');
  const [semester, setSemester] = useState('Ganjil');
  const [topik, setTopik] = useState('Simple Past Tense — My Holiday Experience');
  const [selectedTps, setSelectedTps] = useState<string[]>([]);
  const [bahasa, setBahasa] = useState('Bilingual (Inggris - Indonesia)');
  const [jenisAktivitas, setJenisAktivitas] = useState('Roleplay & Reading Comprehension');
  const [showAnswerKey, setShowAnswerKey] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<LkpdData | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState('');
  const [showPromptPanel, setShowPromptPanel] = useState(false);
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);

  const generatedPrompt = useMemo(
    () =>
      buildLkpdPrompt({
        kelas,
        semester,
        topik,
        bahasa,
        jenisAktivitas,
        tujuanPembelajaran: selectedTps,
        profile,
      }),
    [kelas, semester, topik, bahasa, jenisAktivitas, selectedTps, profile],
  );

  useEffect(() => {
    if (initialDoc && initialDoc.category === 'lkpd') {
      const d = initialDoc.data as LkpdData;
      setData(d);
      setDocId(initialDoc.id);
      setKelas(d.kelas || '8');
      setSemester(d.semester || 'Ganjil');
      setTopik(d.topik || '');
    }
  }, [initialDoc]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/generate/lkpd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kelas,
          semester,
          topik,
          bahasa,
          jenisAktivitas,
          tujuanPembelajaran: selectedTps,
        }),
      });
      const payload = await parseApiJsonResponse<{ data?: LkpdData; error?: string }>(
        res,
        'Gagal menyusun LKPD.',
      );
      const generated = payload.data as LkpdData;
      const newId = `lkpd_${Date.now()}`;
      setData(generated);
      setDocId(newId);
      onSaveDocument({
        id: newId,
        category: 'lkpd',
        title: generated.judul || `LKPD — ${generated.topik}`,
        subtitle: `${generated.bahasa} · ${generated.vocabulary.length} kosakata`,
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
    const manual: LkpdData = {
      judul: `LKPD — ${topik || 'Topik Baru'}`,
      kelas,
      semester,
      topik: topik || 'Topik Baru',
      bahasa,
      tujuanBelajar:
        selectedTps.length > 0
          ? selectedTps
          : [`Students are able to understand and use vocabulary related to ${topik || 'this topic'}.`],
      vocabulary: [
        { word: 'example', ipa: '/ɪɡˈzɑːmpəl/', pos: 'n.', meaning: 'contoh', example: 'This is a clear example.' },
      ],
      grammarFocus: [
        { title: 'Grammar Focus', explanation: 'Tulis penjelasan tata bahasa di sini.', formula: 'S + V + O', examples: ['I study English every day.'] },
      ],
      readingTitle: topik || 'Reading Passage',
      readingText: 'Tulis teks bacaan Bahasa Inggris di sini...',
      readingTranslation: 'Tulis terjemahan Bahasa Indonesia di sini...',
      iceBreaking: 'Tulis aktivitas pemanasan singkat di sini.',
      activities: [
        { part: 'Activity 1', title: 'Vocabulary & Comprehension', type: 'Individual', instruction: 'Answer the questions based on the text above.', items: ['Question 1...', 'Question 2...'] },
      ],
      answerKey: ['1. Jawaban 1', '2. Jawaban 2'],
    };
    setData(manual);
    setDocId(null);
    setEditMode(true);
    setError('');
    setSavedMsg('Mode isi sendiri siap diedit. Klik Simpan setelah selesai.');
  };

  const handleSaveChanges = () => {
    if (!data) return;
    const id = docId || `lkpd_${Date.now()}`;
    setDocId(id);
    onSaveDocument({
      id,
      category: 'lkpd',
      title: data.judul || `LKPD — ${data.topik}`,
      subtitle: `${data.bahasa} · ${data.vocabulary.length} kosakata`,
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
      const id = docId || `lkpd_${Date.now()}`;
      setDocId(id);
      onSaveDocument({
        id,
        category: 'lkpd',
        title: data.judul || `LKPD — ${data.topik}`,
        subtitle: `${data.bahasa} · ${data.vocabulary.length} kosakata`,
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

  const buildWordBody = (d: LkpdData) => `
    <h2 style="text-align:center;margin-bottom:2px;">LEMBAR KERJA PESERTA DIDIK (LKPD)</h2>
    <p style="text-align:center;margin-top:0;font-size:10pt;"><strong>${d.judul}</strong> · Kelas ${d.kelas} / Semester ${d.semester}</p>
    <table>
      <tr><td><strong>Nama Lengkap:</strong> .................................</td><td><strong>Kelas / Absen:</strong> .................</td><td><strong>Tanggal:</strong> ................</td></tr>
    </table>
    <h3>Learning Objectives</h3>
    <ul>${d.tujuanBelajar.map((t) => `<li>${t}</li>`).join('')}</ul>
    <h3>A. Vocabulary List</h3>
    <table>
      <thead><tr><th>Word</th><th>Pronunciation</th><th>POS</th><th>Meaning (ID)</th><th>Example Sentence</th></tr></thead>
      <tbody>${d.vocabulary.map((v) => `<tr><td><strong>${v.word}</strong></td><td>${v.ipa}</td><td>${v.pos}</td><td>${v.meaning}</td><td>${v.example}</td></tr>`).join('')}</tbody>
    </table>
    <h3>B. Grammar Focus</h3>
    ${d.grammarFocus.map((g) => `<p><strong>${g.title}</strong><br/>${g.explanation}<br/><em>Pattern: ${g.formula}</em></p><ul>${g.examples.map((ex) => `<li>${ex}</li>`).join('')}</ul>`).join('')}
    <h3>C. Reading Text: ${d.readingTitle}</h3>
    <p style="white-space:pre-line;">${d.readingText}</p>
    ${showTranslation ? `<p style="font-size:9.5pt;color:#475569;"><em>Terjemahan:</em> ${d.readingTranslation}</p>` : ''}
    <h3>D. Ice Breaking / Warm-Up Activity</h3>
    <p>${d.iceBreaking}</p>
    ${d.activities.map((a) => `<h3>${a.part}: ${a.title} (${a.type})</h3><p><em>${a.instruction}</em></p><ol>${a.items.map((it) => `<li>${it}</li>`).join('')}</ol>`).join('')}
    ${showAnswerKey ? `<h3>Teacher's Answer Key</h3><ol>${d.answerKey.map((k) => `<li>${k}</li>`).join('')}</ol>` : ''}
  `;

  const handleCopy = async () => {
    if (!data) return;
    const text = [
      data.judul,
      `Kelas ${data.kelas} / ${data.semester}`,
      '',
      'VOCABULARY LIST:',
      ...data.vocabulary.map((v) => `- ${v.word} ${v.ipa} (${v.pos}) = ${v.meaning} | e.g. ${v.example}`),
      '',
      `READING: ${data.readingTitle}`,
      data.readingText,
      '',
      ...data.activities.map((a) => `${a.part}: ${a.title}\n${a.instruction}\n${a.items.map((x, i) => `${i + 1}. ${x}`).join('\n')}`),
    ].join('\n');
    await copyPlainText(text);
  };

  return (
    <div className="space-y-6">
      {!embedded && (
        <div className="no-print">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Generator Materi Ajar &amp; LKPD Siap Cetak
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Buat bahan ajar Bahasa Inggris (Inggris / Bilingual) lengkap dengan daftar kosakata, tata bahasa, teks bacaan, ice breaking, dan aktivitas siswa.
          </p>
        </div>
      )}

      <form
        onSubmit={handleGenerate}
        className="no-print bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Kelas</span>
            <select value={kelas} onChange={(e) => setKelas(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
              <option value="7">Kelas 7</option>
              <option value="8">Kelas 8</option>
              <option value="9">Kelas 9</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Semester</span>
            <select value={semester} onChange={(e) => setSemester(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Bahasa Pengantar</span>
            <select value={bahasa} onChange={(e) => setBahasa(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
              <option value="Bilingual (Inggris - Indonesia)">Bilingual (Inggris - Indonesia)</option>
              <option value="Full English (Bahasa Inggris)">Full English</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">Aktivitas Interaktif</span>
            <select value={jenisAktivitas} onChange={(e) => setJenisAktivitas(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
              <option value="Roleplay & Reading Comprehension">Roleplay & Reading</option>
              <option value="Pair Work Dialogue & Games">Pair Work & Games</option>
              <option value="Group Poster & Presentation">Group Poster Project</option>
              <option value="Jigsaw Reading & Gap Fill">Jigsaw & Gap Fill</option>
            </select>
          </label>
        </div>

        <MateriFieldWithPicker
          documents={documents}
          kelas={kelas}
          semester={semester}
          value={topik}
          onChange={setTopik}
          label="Topik / Materi Bahasa Inggris (Bebas / Pilih Langsung)"
          placeholder="Contoh: Procedure Text — How to Make Fried Rice"
        />

        <TpFieldWithPicker
          documents={documents}
          kelas={kelas}
          semester={semester}
          selectedTps={selectedTps}
          onChangeTps={setSelectedTps}
          label="Tujuan Pembelajaran / ATP Acuan LKPD (Opsional)"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-1 flex-wrap">
          <button
            type="button"
            onClick={() => setShowPromptPanel((v) => !v)}
            className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              showPromptPanel
                ? 'border-violet-500 bg-violet-600 text-white'
                : 'border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100'
            }`}
          >
            <FileCode2 className="w-4 h-4" />
            {showPromptPanel ? 'Tutup Prompt' : 'Lihat Prompt'}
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
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 text-sm font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-60 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-300" />}
            {loading ? 'Menyusun LKPD...' : 'Generate Materi & LKPD'}
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </form>

      <InlinePromptPanel
        open={showPromptPanel}
        title="Prompt Gemini — Materi Ajar & LKPD"
        generatedPrompt={generatedPrompt}
        customPrompt={customPrompt}
        onCustomPromptChange={setCustomPrompt}
        onClose={() => setShowPromptPanel(false)}
        profile={profile}
        downloadName={`Prompt_LKPD_Kls_${kelas}_${topik || 'Materi'}`}
        onSaveToArchive={(editedPrompt) => {
          onSaveDocument({
            id: `prompt_${Date.now()}`,
            category: 'prompt',
            title: `Prompt LKPD — ${topik || `Kelas ${kelas}`}`,
            subtitle: `Materi & LKPD · Kelas ${kelas}`,
            kelas,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            data: {
              jenis: 'lkpd',
              judul: `Prompt LKPD — ${topik || `Kelas ${kelas}`}`,
              kelas,
              semester,
              topik,
              promptText: editedPrompt,
            },
          });
        }}
      />

      {data && (
        <div className="space-y-3">
          <div className="no-print flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
                <button
                  type="button"
                  onClick={() => setShowAnswerKey(false)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    !showAnswerKey
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Lembar Siswa (Siap Print)
                </button>
                <button
                  type="button"
                  onClick={() => setShowAnswerKey(true)}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    showAnswerKey
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Paket Guru (+ Kunci)
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditMode(false);
                  setShowAnswerKey(false);
                  window.setTimeout(() => printElementDocument(false), 80);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Lembar Siswa
              </button>
              <button
                type="button"
                onClick={() => setEditMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                  editMode
                    ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                    : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                }`}
              >
                {editMode ? <Check className="w-3.5 h-3.5" /> : <PenLine className="w-3.5 h-3.5" />}
                {editMode ? 'Selesai Edit' : 'Edit LKPD'}
              </button>
              <button
                type="button"
                onClick={() => setShowTranslation((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {showTranslation ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                {showTranslation ? 'Terjemahan: ON' : 'Terjemahan: OFF'}
              </button>
            </div>
            {editMode && (
              <span className="text-[11px] font-medium text-emerald-700">
                Mode Edit aktif — setiap perubahan tersimpan otomatis.
              </span>
            )}
          </div>

          {!showAnswerKey && (
            <div className="no-print rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
              <strong>Mode Lembar LKPD Siswa:</strong> Kunci jawaban &amp; panduan guru disembunyikan. Lembar kerja ini siap langsung dicetak atau diunduh Word dan dibagikan ke siswa.
            </div>
          )}

          <div className="a4-sheet p-6 sm:p-10 print-container">
            <DocActionBar
              onSave={handleSaveChanges}
              savedLabel={savedMsg || undefined}
              onCopy={handleCopy}
              onPrint={() => {
                setEditMode(false);
                window.setTimeout(() => printElementDocument(false), 60);
              }}
              onExportWord={() =>
                exportHtmlToWord(`LKPD_Kelas_${data.kelas}_${data.topik.replace(/\s+/g, '_')}`, buildWordBody(data), profile)
              }
              onExportCsv={() =>
                exportRowsToCsv(
                  `Vocabulary_LKPD_Kls_${data.kelas}.csv`,
                  ['Word', 'IPA', 'Part of Speech', 'Meaning', 'Example'],
                  data.vocabulary.map((v) => [v.word, v.ipa, v.pos, v.meaning, v.example]),
                )
              }
              csvLabel="Export Vocab (.csv)"
            />

            <Letterhead profile={profile} />

            <div className="text-center mb-4">
              <div className="text-xs font-sans font-semibold tracking-wider uppercase text-[#0f1f4b]">
                Student Worksheet · Lembar Kerja Peserta Didik (LKPD)
              </div>
              {editMode ? (
                <input
                  type="text"
                  value={data.judul}
                  onChange={(e) => setData({ ...data, judul: e.target.value })}
                  className="no-print mt-1.5 w-full max-w-xl mx-auto px-3 py-1.5 text-center text-base font-bold border border-indigo-300 rounded-md bg-indigo-50/40"
                />
              ) : (
                <h2
                  contentEditable
                  suppressContentEditableWarning
                  onBlur={(e) => setData({ ...data, judul: e.currentTarget.textContent || '' })}
                  className="doc-editable text-lg font-bold text-slate-950 mt-1"
                >
                  {data.judul}
                </h2>
              )}
            </div>

            {/* Student Identity Box */}
            <table className="w-full border-collapse border border-slate-400 text-xs font-sans mb-6">
              <tbody>
                <tr>
                  <td className="border border-slate-400 px-3 py-2 w-[45%]">
                    <strong>Student Name:</strong> .........................................
                  </td>
                  <td className="border border-slate-400 px-3 py-2 w-[27%]">
                    <strong>Class / No:</strong> {data.kelas} / .......
                  </td>
                  <td className="border border-slate-400 px-3 py-2 w-[28%]">
                    <strong>Date:</strong> .......................
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="space-y-6 text-[12.5px] leading-relaxed">
              {/* Objectives */}
              <section>
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className="text-sm font-bold text-slate-900 font-sans">Learning Objectives</h3>
                  {editMode && (
                    <button
                      type="button"
                      onClick={() =>
                        setData({ ...data, tujuanBelajar: [...data.tujuanBelajar, ''] })
                      }
                      className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Tambah Tujuan
                    </button>
                  )}
                </div>
                {editMode ? (
                  <div className="no-print space-y-1.5">
                    {data.tujuanBelajar.map((t, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={t}
                          onChange={(e) => {
                            const next = [...data.tujuanBelajar];
                            next[i] = e.target.value;
                            setData({ ...data, tujuanBelajar: next });
                          }}
                          className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setData({
                              ...data,
                              tujuanBelajar: data.tujuanBelajar.filter((_, idx) => idx !== i),
                            })
                          }
                          aria-label="Hapus tujuan"
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <ul className="list-disc pl-5 space-y-0.5">
                    {data.tujuanBelajar.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Vocabulary List */}
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-slate-900 font-sans">A. Vocabulary List</h3>
                  {editMode && (
                    <button
                      type="button"
                      onClick={() =>
                        setData({
                          ...data,
                          vocabulary: [
                            ...data.vocabulary,
                            { word: '', ipa: '', pos: 'n.', meaning: '', example: '' },
                          ],
                        })
                      }
                      className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Tambah Kosakata
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-400 text-[12px]">
                    <thead>
                      <tr className="bg-slate-100 font-sans text-xs">
                        <th className="border border-slate-400 px-2.5 py-1.5 text-left">Word</th>
                        <th className="border border-slate-400 px-2.5 py-1.5 text-left">IPA</th>
                        <th className="border border-slate-400 px-2 py-1.5 text-center w-14">POS</th>
                        <th className="border border-slate-400 px-2.5 py-1.5 text-left">Meaning (ID)</th>
                        <th className="border border-slate-400 px-2.5 py-1.5 text-left">Example Sentence</th>
                        {editMode && <th className="no-print border border-slate-400 px-1.5 py-1.5 w-8" />}
                      </tr>
                    </thead>
                    <tbody>
                      {data.vocabulary.map((v, i) => (
                        <tr key={i}>
                          {editMode ? (
                            <>
                              <td className="border border-slate-400 p-1">
                                <input
                                  type="text"
                                  value={v.word}
                                  onChange={(e) => {
                                    const next = [...data.vocabulary];
                                    next[i] = { ...next[i], word: e.target.value };
                                    setData({ ...data, vocabulary: next });
                                  }}
                                  className="w-full px-1.5 py-1 text-xs border border-slate-200 rounded font-semibold"
                                />
                              </td>
                              <td className="border border-slate-400 p-1">
                                <input
                                  type="text"
                                  value={v.ipa}
                                  onChange={(e) => {
                                    const next = [...data.vocabulary];
                                    next[i] = { ...next[i], ipa: e.target.value };
                                    setData({ ...data, vocabulary: next });
                                  }}
                                  className="w-full px-1.5 py-1 text-[11px] font-mono border border-slate-200 rounded"
                                />
                              </td>
                              <td className="border border-slate-400 p-1">
                                <input
                                  type="text"
                                  value={v.pos}
                                  onChange={(e) => {
                                    const next = [...data.vocabulary];
                                    next[i] = { ...next[i], pos: e.target.value };
                                    setData({ ...data, vocabulary: next });
                                  }}
                                  className="w-full px-1 py-1 text-center text-xs border border-slate-200 rounded"
                                />
                              </td>
                              <td className="border border-slate-400 p-1">
                                <input
                                  type="text"
                                  value={v.meaning}
                                  onChange={(e) => {
                                    const next = [...data.vocabulary];
                                    next[i] = { ...next[i], meaning: e.target.value };
                                    setData({ ...data, vocabulary: next });
                                  }}
                                  className="w-full px-1.5 py-1 text-xs border border-slate-200 rounded"
                                />
                              </td>
                              <td className="border border-slate-400 p-1">
                                <input
                                  type="text"
                                  value={v.example}
                                  onChange={(e) => {
                                    const next = [...data.vocabulary];
                                    next[i] = { ...next[i], example: e.target.value };
                                    setData({ ...data, vocabulary: next });
                                  }}
                                  className="w-full px-1.5 py-1 text-xs border border-slate-200 rounded"
                                />
                              </td>
                              <td className="no-print border border-slate-400 p-1 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setData({
                                      ...data,
                                      vocabulary: data.vocabulary.filter((_, idx) => idx !== i),
                                    })
                                  }
                                  className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="border border-slate-400 px-2.5 py-1.5 font-semibold">{v.word}</td>
                              <td className="border border-slate-400 px-2.5 py-1.5 font-mono text-[11px] text-slate-600">{v.ipa}</td>
                              <td className="border border-slate-400 px-2 py-1.5 text-center italic text-xs">{v.pos}</td>
                              <td className="border border-slate-400 px-2.5 py-1.5">{v.meaning}</td>
                              <td className="border border-slate-400 px-2.5 py-1.5 italic">{v.example}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Grammar Focus */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 font-sans">B. Grammar Focus</h3>
                  {editMode && (
                    <button
                      type="button"
                      onClick={() =>
                        setData({
                          ...data,
                          grammarFocus: [
                            ...data.grammarFocus,
                            { title: 'Grammar Point', explanation: '', formula: '', examples: [''] },
                          ],
                        })
                      }
                      className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Tambah Grammar
                    </button>
                  )}
                </div>
                {data.grammarFocus.map((g, i) => (
                  <div key={i} className="border border-slate-300 rounded p-3.5 bg-slate-50/70 space-y-2">
                    {editMode ? (
                      <>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={g.title}
                            onChange={(e) => {
                              const next = [...data.grammarFocus];
                              next[i] = { ...next[i], title: e.target.value };
                              setData({ ...data, grammarFocus: next });
                            }}
                            placeholder="Judul grammar"
                            className="flex-1 px-2.5 py-1 text-xs font-bold border border-slate-300 rounded bg-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setData({
                                ...data,
                                grammarFocus: data.grammarFocus.filter((_, idx) => idx !== i),
                              })
                            }
                            className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={g.explanation}
                          onChange={(e) => {
                            const next = [...data.grammarFocus];
                            next[i] = { ...next[i], explanation: e.target.value };
                            setData({ ...data, grammarFocus: next });
                          }}
                          placeholder="Penjelasan"
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                        />
                        <input
                          type="text"
                          value={g.formula}
                          onChange={(e) => {
                            const next = [...data.grammarFocus];
                            next[i] = { ...next[i], formula: e.target.value };
                            setData({ ...data, grammarFocus: next });
                          }}
                          placeholder="Pola kalimat / Formula"
                          className="w-full px-2.5 py-1 text-xs font-mono border border-slate-300 rounded bg-white"
                        />
                        <textarea
                          rows={2}
                          value={g.examples.join('\n')}
                          onChange={(e) => {
                            const next = [...data.grammarFocus];
                            next[i] = {
                              ...next[i],
                              examples: e.target.value.split('\n'),
                            };
                            setData({ ...data, grammarFocus: next });
                          }}
                          placeholder="Contoh kalimat (1 kalimat per baris)"
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                        />
                      </>
                    ) : (
                      <>
                        <div className="font-bold font-sans text-xs text-[#0f1f4b]">{g.title}</div>
                        <p className="mt-1">{g.explanation}</p>
                        <div className="mt-2 font-mono text-xs bg-white border border-slate-200 px-3 py-1.5 rounded text-slate-900">
                          {g.formula}
                        </div>
                        <ul className="list-disc pl-5 mt-2 space-y-0.5 text-xs italic">
                          {g.examples.filter(Boolean).map((ex, idx) => (
                            <li key={idx}>{ex}</li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                ))}
              </section>

              {/* Reading Text */}
              <section className="space-y-2">
                {editMode ? (
                  <>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 font-sans shrink-0">C. Reading Passage —</h3>
                      <input
                        type="text"
                        value={data.readingTitle}
                        onChange={(e) => setData({ ...data, readingTitle: e.target.value })}
                        className="flex-1 px-2.5 py-1 text-xs font-bold border border-slate-300 rounded bg-white"
                      />
                    </div>
                    <textarea
                      rows={6}
                      value={data.readingText}
                      onChange={(e) => setData({ ...data, readingText: e.target.value })}
                      className="w-full p-3 text-[13px] leading-relaxed border border-slate-300 rounded bg-white"
                    />
                    <textarea
                      rows={3}
                      value={data.readingTranslation}
                      onChange={(e) => setData({ ...data, readingTranslation: e.target.value })}
                      placeholder="Terjemahan Bahasa Indonesia (opsional)"
                      className="w-full p-2.5 text-xs border border-slate-300 rounded bg-slate-50"
                    />
                  </>
                ) : (
                  <>
                    <h3 className="text-sm font-bold text-slate-900 font-sans mb-2">
                      C. Reading Passage — {data.readingTitle}
                    </h3>
                    <div className="border border-slate-400 p-4 rounded bg-white">
                      <p
                        contentEditable
                        suppressContentEditableWarning
                        onBlur={(e) => setData({ ...data, readingText: e.currentTarget.textContent || '' })}
                        className="doc-editable whitespace-pre-line text-[13px] leading-7"
                      >
                        {data.readingText}
                      </p>
                    </div>
                    {showTranslation && data.readingTranslation && (
                      <div className="mt-2 p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 italic">
                        <span className="font-sans font-semibold not-italic text-slate-800">Terjemahan: </span>
                        {data.readingTranslation}
                      </div>
                    )}
                  </>
                )}
              </section>

              {/* Ice Breaking */}
              <section className="print-avoid-break">
                <h3 className="text-sm font-bold text-slate-900 font-sans mb-1.5">
                  D. Ice Breaking / Warm-Up Activity
                </h3>
                {editMode ? (
                  <textarea
                    rows={3}
                    value={data.iceBreaking}
                    onChange={(e) => setData({ ...data, iceBreaking: e.target.value })}
                    className="w-full p-2.5 text-xs border border-slate-300 rounded bg-amber-50/40"
                  />
                ) : (
                  <p className="border border-slate-300 bg-amber-50/40 rounded p-3 text-xs leading-relaxed">
                    {data.iceBreaking}
                  </p>
                )}
              </section>

              {/* Worksheet Activities */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 font-sans">E. Interactive Worksheet Activities</h3>
                  {editMode && (
                    <button
                      type="button"
                      onClick={() =>
                        setData({
                          ...data,
                          activities: [
                            ...data.activities,
                            {
                              part: `Activity ${data.activities.length + 1}`,
                              title: 'New Activity',
                              type: 'Individual',
                              instruction: '',
                              items: [''],
                            },
                          ],
                        })
                      }
                      className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Tambah Aktivitas
                    </button>
                  )}
                </div>
                {data.activities.map((a, i) => (
                  <div key={i} className="border border-slate-300 rounded p-4 print-avoid-break space-y-2">
                    {editMode ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            value={a.part}
                            onChange={(e) => {
                              const next = [...data.activities];
                              next[i] = { ...next[i], part: e.target.value };
                              setData({ ...data, activities: next });
                            }}
                            placeholder="Activity 1"
                            className="sm:col-span-3 px-2 py-1 text-xs font-bold border border-slate-300 rounded bg-white"
                          />
                          <input
                            type="text"
                            value={a.title}
                            onChange={(e) => {
                              const next = [...data.activities];
                              next[i] = { ...next[i], title: e.target.value };
                              setData({ ...data, activities: next });
                            }}
                            placeholder="Judul aktivitas"
                            className="sm:col-span-5 px-2 py-1 text-xs font-semibold border border-slate-300 rounded bg-white"
                          />
                          <input
                            type="text"
                            value={a.type}
                            onChange={(e) => {
                              const next = [...data.activities];
                              next[i] = { ...next[i], type: e.target.value };
                              setData({ ...data, activities: next });
                            }}
                            placeholder="Pair/Group/Individual"
                            className="sm:col-span-3 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setData({
                                ...data,
                                activities: data.activities.filter((_, idx) => idx !== i),
                              })
                            }
                            className="sm:col-span-1 p-1.5 text-slate-400 hover:text-red-600 cursor-pointer flex justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={a.instruction}
                          onChange={(e) => {
                            const next = [...data.activities];
                            next[i] = { ...next[i], instruction: e.target.value };
                            setData({ ...data, activities: next });
                          }}
                          placeholder="Instruksi pengerjaan"
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                        />
                        <textarea
                          rows={3}
                          value={a.items.join('\n')}
                          onChange={(e) => {
                            const next = [...data.activities];
                            next[i] = { ...next[i], items: e.target.value.split('\n') };
                            setData({ ...data, activities: next });
                          }}
                          placeholder="Daftar soal/langkah (1 per baris)"
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                        />
                      </>
                    ) : (
                      <>
                        <div className="font-bold font-sans text-xs text-[#0f1f4b]">
                          {a.part}: {a.title} · <span className="font-normal text-slate-600">{a.type}</span>
                        </div>
                        <p className="italic text-xs text-slate-700 mt-1 mb-2.5">{a.instruction}</p>
                        <ol className="list-decimal pl-5 space-y-2.5 text-[12.5px]">
                          {a.items.filter(Boolean).map((it, idx) => (
                            <li key={idx}>
                              <span>{it}</span>
                              <div className="mt-1.5 border-b border-dotted border-slate-400 h-4" />
                            </li>
                          ))}
                        </ol>
                      </>
                    )}
                  </div>
                ))}
              </section>

              {/* Answer Key */}
              {showAnswerKey && (
                <section className="pt-4 border-t border-dashed border-slate-400 print-page-break">
                  <h3 className="text-sm font-bold text-slate-900 font-sans mb-2">
                    Teacher&apos;s Guide — Kunci Jawaban
                  </h3>
                  {editMode ? (
                    <textarea
                      rows={4}
                      value={data.answerKey.join('\n')}
                      onChange={(e) => setData({ ...data, answerKey: e.target.value.split('\n') })}
                      placeholder="1 kunci jawaban per baris"
                      className="w-full p-2.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  ) : (
                    <ol className="list-decimal pl-5 space-y-1 text-xs">
                      {data.answerKey.filter(Boolean).map((k, i) => (
                        <li key={i}>{k}</li>
                      ))}
                    </ol>
                  )}
                </section>
              )}
            </div>

            {showAnswerKey && <SignatureBlock profile={profile} />}
          </div>
        </div>
      )}
    </div>
  );
}
