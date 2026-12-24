import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles, Plus, Trash2, FileSpreadsheet, Printer, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useDocumentAutoSave } from '../utils/useAutoSave';
import { parseApiJsonResponse } from '../utils/apiResponse';
import type { RubricRecord, SavedDocument, SchoolProfile, VocabBankData } from '../types';
import { DocActionBar } from './DocActionBar';
import { Letterhead, SignatureBlock } from './Letterhead';
import { copyPlainText, exportHtmlToWord, exportRowsToCsv, printElementDocument } from '../utils/exporters';

const SPEAKING_CRITERIA = [
  { key: 'pronunciation', label: 'Pronunciation & Intonation', weight: 25, desc: 'Pelafalan, penekanan kata, dan intonasi yang jelas.' },
  { key: 'fluency', label: 'Fluency & Delivery', weight: 25, desc: 'Kelancaran berbicara, jeda alami, dan rasa percaya diri.' },
  { key: 'grammar', label: 'Grammar Accuracy', weight: 25, desc: 'Ketepatan penggunaan tenses dan struktur kalimat.' },
  { key: 'vocabulary', label: 'Vocabulary Range', weight: 25, desc: 'Kesesuaian dan variasi kosakata sesuai konteks.' },
];

const WRITING_CRITERIA = [
  { key: 'content', label: 'Content & Task Achievement', weight: 30, desc: 'Relevansi ide, kelengkapan informasi, dan tujuan teks.' },
  { key: 'organization', label: 'Text Organization', weight: 20, desc: 'Struktur generik teks dan kohesi antarparagraf.' },
  { key: 'grammar', label: 'Language Features & Grammar', weight: 25, desc: 'Ketepatan tata bahasa dan pola kalimat.' },
  { key: 'vocabulary', label: 'Vocabulary & Word Choice', weight: 15, desc: 'Pilihan kata tepat dan komunikatif.' },
  { key: 'mechanics', label: 'Spelling & Mechanics', weight: 10, desc: 'Ejaan, huruf kapital, dan tanda baca.' },
];

function getPredicate(score: number): string {
  if (score >= 90) return 'Sangat Baik (A)';
  if (score >= 80) return 'Baik (B)';
  if (score >= 70) return 'Cukup (C)';
  return 'Perlu Bimbingan (D)';
}

interface PenunjangViewProps {
  profile: SchoolProfile;
  records: RubricRecord[];
  onChangeRecords: (next: RubricRecord[]) => void;
  initialVocabDoc?: SavedDocument | null;
  onSaveDocument: (doc: SavedDocument) => void;
}

export function PenunjangView({
  profile,
  records,
  onChangeRecords,
  initialVocabDoc,
  onSaveDocument,
}: PenunjangViewProps) {
  const [subTab, setSubTab] = useState<'rubrik' | 'vocab'>('rubrik');

  // Rubric state
  const [skill, setSkill] = useState<'Speaking' | 'Writing'>('Speaking');
  const [studentName, setStudentName] = useState('');
  const [kelas, setKelas] = useState('VIII-A');
  const [taskTitle, setTaskTitle] = useState('Describing My Favorite Place');
  const [notes, setNotes] = useState('');
  const [scores, setScores] = useState<Record<string, number>>({
    pronunciation: 3,
    fluency: 3,
    grammar: 3,
    vocabulary: 3,
    content: 3,
    organization: 3,
    mechanics: 3,
  });

  // Vocab Bank state
  const [vocabTopik, setVocabTopik] = useState('Environmental Awareness & Recycling');
  const [vocabKelas, setVocabKelas] = useState('8');
  const [jumlahKata, setJumlahKata] = useState(12);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [vocabData, setVocabData] = useState<VocabBankData | null>(null);
  const [vocabDocId, setVocabDocId] = useState<string | null>(null);
  const [vocabSavedMsg, setVocabSavedMsg] = useState('');
  const [rubricSavedMsg, setRubricSavedMsg] = useState('');

  useEffect(() => {
    if (initialVocabDoc && initialVocabDoc.category === 'vocab') {
      setVocabData(initialVocabDoc.data as VocabBankData);
      setVocabDocId(initialVocabDoc.id);
      setSubTab('vocab');
    }
  }, [initialVocabDoc]);

  const persistVocabDoc = (next: VocabBankData, msg?: string) => {
    const id = vocabDocId || `vocab_${Date.now()}`;
    setVocabDocId(id);
    onSaveDocument({
      id,
      category: 'vocab',
      title: `Vocab & Grammar Bank — ${next.topik}`,
      subtitle: `CEFR ${next.cefrLevel} · ${next.vocabulary.length} kata`,
      kelas: next.kelas,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      data: next,
    });
    if (msg) {
      setVocabSavedMsg(msg);
      window.setTimeout(() => setVocabSavedMsg(''), 2400);
    }
  };

  useDocumentAutoSave(
    Boolean(vocabData),
    vocabData ? `${vocabDocId || 'new'}::${JSON.stringify(vocabData)}` : null,
    () => {
      if (vocabData) persistVocabDoc(vocabData, 'Tersimpan otomatis.');
    },
    800,
  );

  const criteria = skill === 'Speaking' ? SPEAKING_CRITERIA : WRITING_CRITERIA;
  const finalScore = Math.round(
    criteria.reduce((acc, c) => acc + ((scores[c.key] || 1) / 4) * c.weight, 0) * 10,
  ) / 10;
  const predicate = getPredicate(finalScore);

  const handleSaveRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const record: RubricRecord = {
      id: `rub_${Date.now()}`,
      skill,
      studentName: studentName.trim() || `Siswa ${records.length + 1}`,
      kelas,
      taskTitle,
      scores: Object.fromEntries(criteria.map((c) => [c.key, scores[c.key] || 1])),
      finalScore,
      predicate,
      notes,
      date: new Date().toLocaleDateString('id-ID'),
    };
    onChangeRecords([record, ...records]);
    setStudentName('');
    setNotes('');
    setRubricSavedMsg(`Skor "${record.studentName}" berhasil disimpan (${record.finalScore}).`);
    window.setTimeout(() => setRubricSavedMsg(''), 2800);
  };

  const handleExportRecords = () => {
    exportRowsToCsv(
      'Rekap_Nilai_Rubrik_Bahasa_Inggris.csv',
      ['Tanggal', 'Nama Siswa', 'Kelas', 'Skill', 'Tugas', 'Skor Akhir', 'Predikat', 'Catatan'],
      records.map((r) => [r.date, r.studentName, r.kelas, r.skill, r.taskTitle, r.finalScore, r.predicate, r.notes]),
    );
  };

  const handleGenerateVocab = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/generate/vocab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topik: vocabTopik, kelas: vocabKelas, jumlahKata }),
      });
      const payload = await parseApiJsonResponse<{ data?: VocabBankData; error?: string }>(
        res,
        'Gagal membuat bank kosakata.',
      );
      const generated = payload.data as VocabBankData;
      const newId = `vocab_${Date.now()}`;
      setVocabData(generated);
      setVocabDocId(newId);
      onSaveDocument({
        id: newId,
        category: 'vocab',
        title: `Vocab & Grammar Bank — ${generated.topik}`,
        subtitle: `CEFR ${generated.cefrLevel} · ${generated.vocabulary.length} kata`,
        kelas: generated.kelas,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        data: generated,
      });
      setVocabSavedMsg('Tersimpan otomatis ke arsip akun Anda.');
      window.setTimeout(() => setVocabSavedMsg(''), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan jaringan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Fitur Penunjang Guru Bahasa Inggris
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Kalkulator rubrik penilaian cepat Speaking/Writing dan generator Vocabulary & Grammar Bank tingkat SMP.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSubTab('rubrik')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              subTab === 'rubrik' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rubrik Penilaian Cepat
          </button>
          <button
            type="button"
            onClick={() => setSubTab('vocab')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              subTab === 'vocab' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Vocabulary & Grammar Bank
          </button>
        </div>
      </div>

      {/* TAB 1: RUBRIK PENILAIAN CEPAT */}
      {subTab === 'rubrik' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveRecord} className="no-print bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">Keterampilan:</span>
                {(['Speaking', 'Writing'] as const).map((sk) => (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => setSkill(sk)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-md border cursor-pointer ${
                      skill === sk
                        ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {sk}
                  </button>
                ))}
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-500">Nilai Akhir Terhitung</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-[#0f1f4b]">
                  {finalScore}{' '}
                  <span className="text-xs font-sans font-semibold text-slate-600">· {predicate}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Nama Peserta Didik</span>
                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Contoh: Nadia Larasati"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Kelas</span>
                <input
                  type="text"
                  value={kelas}
                  onChange={(e) => setKelas(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Judul Tugas / Penilaian</span>
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
              {criteria.map((c) => {
                const current = scores[c.key] || 3;
                return (
                  <div key={c.key} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {c.label}{' '}
                        <span className="text-xs font-mono font-normal text-slate-500">({c.weight}%)</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{c.desc}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {[1, 2, 3, 4].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setScores((prev) => ({ ...prev, [c.key]: val }))}
                          className={`w-10 h-10 rounded-md border text-xs font-mono font-bold transition-colors cursor-pointer ${
                            current === val
                              ? 'bg-[#0f1f4b] text-amber-300 border-[#0f1f4b]'
                              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {val}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end gap-4">
              <label className="block flex-1">
                <span className="text-xs font-medium text-slate-700">Catatan Umpan Balik Guru</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Intonasi bagus, tingkatkan penggunaan past verb."
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-4 h-4 text-amber-300" />
                Simpan Skor Siswa
              </button>
            </div>
            {rubricSavedMsg && (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{rubricSavedMsg}</span>
              </div>
            )}
          </form>

          {/* Saved Rubric Records */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="no-print px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Daftar Nilai Rubrik Tersimpan ({records.length})
              </h2>
              {records.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportRecords}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => printElementDocument(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-300" /> Cetak Rekap
                  </button>
                </div>
              )}
            </div>
            {records.length === 0 ? (
              <div className="px-6 py-8 text-center text-xs text-slate-500">
                Belum ada skor rubrik siswa tersimpan. Gunakan kalkulator di atas untuk mulai menilai.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 text-left">Nama Siswa</th>
                      <th className="px-3 py-2.5 text-left">Kelas</th>
                      <th className="px-3 py-2.5 text-left">Skill</th>
                      <th className="px-3 py-2.5 text-left">Tugas</th>
                      <th className="px-3 py-2.5 text-right">Nilai</th>
                      <th className="px-3 py-2.5 text-left">Predikat</th>
                      <th className="px-3 py-2.5 text-left">Catatan</th>
                      <th className="no-print px-3 py-2.5 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{r.studentName}</td>
                        <td className="px-3 py-2.5">{r.kelas}</td>
                        <td className="px-3 py-2.5">{r.skill}</td>
                        <td className="px-3 py-2.5 text-slate-600">{r.taskTitle}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums">{r.finalScore}</td>
                        <td className="px-3 py-2.5">{r.predicate}</td>
                        <td className="px-3 py-2.5 text-slate-600">{r.notes || '-'}</td>
                        <td className="no-print px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => onChangeRecords(records.filter((x) => x.id !== r.id))}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                            aria-label="Hapus catatan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: VOCABULARY & GRAMMAR BANK */}
      {subTab === 'vocab' && (
        <div className="space-y-6">
          <form onSubmit={handleGenerateVocab} className="no-print bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
              <label className="block lg:col-span-2">
                <span className="text-xs font-medium text-slate-700">Topik / Tema Pembelajaran</span>
                <input
                  type="text"
                  required
                  value={vocabTopik}
                  onChange={(e) => setVocabTopik(e.target.value)}
                  placeholder="Contoh: Healthy Lifestyle & Food"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Kelas</span>
                <select value={vocabKelas} onChange={(e) => setVocabKelas(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white">
                  <option value="7">Kelas 7</option>
                  <option value="8">Kelas 8</option>
                  <option value="9">Kelas 9</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Jumlah Kosakata</span>
                <input
                  type="number"
                  min={6}
                  max={25}
                  value={jumlahKata}
                  onChange={(e) => setJumlahKata(Math.max(6, Math.min(25, Number(e.target.value) || 12)))}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
                />
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-60 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-300" />}
                {loading ? 'Menyusun Bank Kata...' : 'Generate Vocabulary Bank'}
              </button>
            </div>
            {error && (
              <div className="flex items-start gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md px-3.5 py-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </form>

          {vocabData && (
            <div className="a4-sheet p-6 sm:p-10 print-container">
              <DocActionBar
                onSave={() => persistVocabDoc(vocabData, 'Perubahan berhasil disimpan.')}
                savedLabel={vocabSavedMsg || undefined}
                onCopy={async () => {
                  await copyPlainText(
                    vocabData.vocabulary
                      .map((v) => `${v.word} ${v.ipa} (${v.pos}) — ${v.meaning} | ${v.example}`)
                      .join('\n'),
                  );
                }}
                onPrint={() => printElementDocument(false)}
                onExportWord={() =>
                  exportHtmlToWord(
                    `Vocab_Bank_Kls_${vocabData.kelas}_${vocabData.topik.replace(/\s+/g, '_')}`,
                    `<h2 style="text-align:center;">VOCABULARY & GRAMMAR BANK</h2><p style="text-align:center;">${vocabData.topik} · Kelas ${vocabData.kelas} · CEFR ${vocabData.cefrLevel}</p>
                    <table><thead><tr><th>Word</th><th>IPA</th><th>POS</th><th>Meaning</th><th>Synonym</th><th>Example</th></tr></thead>
                    <tbody>${vocabData.vocabulary.map((v) => `<tr><td><strong>${v.word}</strong></td><td>${v.ipa}</td><td>${v.pos}</td><td>${v.meaning}</td><td>${v.synonym}</td><td>${v.example}</td></tr>`).join('')}</tbody></table>
                    <h3>Grammar Notes</h3>${vocabData.grammarNotes.map((g) => `<p><strong>${g.title}</strong> (${g.formula}): ${g.explanation}</p>`).join('')}
                    <h3>Useful Collocations</h3><ul>${vocabData.collocations.map((c) => `<li>${c}</li>`).join('')}</ul>`,
                    profile,
                  )
                }
                onExportCsv={() =>
                  exportRowsToCsv(
                    `Vocab_Bank_Kls_${vocabData.kelas}.csv`,
                    ['Word', 'IPA', 'POS', 'Meaning', 'Synonym', 'Example'],
                    vocabData.vocabulary.map((v) => [v.word, v.ipa, v.pos, v.meaning, v.synonym, v.example]),
                  )
                }
                csvLabel="Export CSV"
              />

              <Letterhead profile={profile} />

              <div className="mb-6">
                <h2 className="text-center text-base sm:text-lg font-bold uppercase text-slate-950">
                  Vocabulary &amp; Grammar Bank
                </h2>
                <div className="mt-3 border-t border-b border-slate-300 py-2 px-1 font-sans text-xs text-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1">
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">Nama Guru</span>
                    <span className="font-semibold text-slate-950">: {profile.namaGuru || '-'}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">Topik</span>
                    <span>: {vocabData.topik}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">NIP</span>
                    <span className="font-mono tabular-nums">: {profile.nipGuru || '-'}</span>
                  </div>
                  <div className="flex gap-2">
                    <span className="w-28 shrink-0 text-slate-600">Kelas / Level</span>
                    <span>: Kelas {vocabData.kelas} · {vocabData.cefrLevel}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-6 text-[12px]">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-400">
                    <thead>
                      <tr className="bg-slate-100 font-sans text-xs">
                        <th className="border border-slate-400 px-2.5 py-2 text-left">Word</th>
                        <th className="border border-slate-400 px-2 py-2 text-left">IPA</th>
                        <th className="border border-slate-400 px-2 py-2 text-center w-12">POS</th>
                        <th className="border border-slate-400 px-2.5 py-2 text-left">Meaning (ID)</th>
                        <th className="border border-slate-400 px-2 py-2 text-left">Synonym</th>
                        <th className="border border-slate-400 px-2.5 py-2 text-left">Example Sentence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vocabData.vocabulary.map((v, i) => (
                        <tr key={i}>
                          <td className="border border-slate-400 px-2.5 py-1.5 font-semibold">{v.word}</td>
                          <td className="border border-slate-400 px-2 py-1.5 font-mono text-[11px] text-slate-600">{v.ipa}</td>
                          <td className="border border-slate-400 px-2 py-1.5 text-center italic">{v.pos}</td>
                          <td className="border border-slate-400 px-2.5 py-1.5">{v.meaning}</td>
                          <td className="border border-slate-400 px-2 py-1.5 italic text-slate-700">{v.synonym}</td>
                          <td className="border border-slate-400 px-2.5 py-1.5 italic">{v.example}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <section className="space-y-2.5">
                  <h3 className="text-sm font-bold font-sans text-slate-900">Grammar Notes</h3>
                  {vocabData.grammarNotes.map((g, i) => (
                    <div key={i} className="border border-slate-300 rounded p-3 bg-slate-50/70">
                      <div className="font-bold font-sans text-xs text-[#0f1f4b]">{g.title}</div>
                      <p className="mt-1">{g.explanation}</p>
                      <div className="font-mono text-xs bg-white border border-slate-200 px-2.5 py-1 rounded mt-1.5">
                        {g.formula}
                      </div>
                      <ul className="list-disc pl-5 mt-1.5 italic space-y-0.5">
                        {g.examples.map((ex, idx) => (
                          <li key={idx}>{ex}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>

                <section>
                  <h3 className="text-sm font-bold font-sans text-slate-900 mb-1.5">Useful Collocations</h3>
                  <p className="text-xs leading-relaxed text-slate-800">
                    {vocabData.collocations.join(' · ')}
                  </p>
                </section>
              </div>

              <SignatureBlock profile={profile} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
