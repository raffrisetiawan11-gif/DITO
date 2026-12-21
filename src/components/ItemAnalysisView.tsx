import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Plus,
  Trash2,
  Download,
  Printer,
  RotateCcw,
  FileSpreadsheet,
  AlertCircle,
  Save,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import type { AnalysisDataset, ItemConfig, SchoolProfile } from '../types';
import { computeItemAnalysis, parseCsvToAnalysis } from '../utils/itemAnalysis';
import { SAMPLE_ANALYSIS_DATASET } from '../utils/storage';
import { exportHtmlToWord, exportRowsToCsv, printElementDocument } from '../utils/exporters';
import { Letterhead, SignatureBlock } from './Letterhead';

interface ItemAnalysisViewProps {
  profile: SchoolProfile;
  dataset: AnalysisDataset;
  onChange: (next: AnalysisDataset) => void;
  onForceSave?: () => void;
}

type AnalysisTab = 'ringkasan' | 'input' | 'butir' | 'siswa';

export function ItemAnalysisView({ profile, dataset, onChange, onForceSave }: ItemAnalysisViewProps) {
  const [savedNotice, setSavedNotice] = useState(false);
  const [tab, setTab] = useState<AnalysisTab>('ringkasan');
  const [csvError, setCsvError] = useState('');
  const [csvInfo, setCsvInfo] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const summary = useMemo(() => computeItemAnalysis(dataset), [dataset]);

  const updateMeta = <K extends keyof AnalysisDataset>(key: K, val: AnalysisDataset[K]) => {
    onChange({ ...dataset, [key]: val });
  };

  const updateItem = (idx: number, patch: Partial<ItemConfig>) => {
    const next = [...dataset.items];
    next[idx] = { ...next[idx], ...patch };
    onChange({ ...dataset, items: next });
  };

  const addItem = (type: 'PG' | 'Esai') => {
    const count = dataset.items.filter((i) => i.type === type).length + 1;
    const newItem: ItemConfig = {
      id: `${type.toLowerCase()}_${Date.now()}`,
      label: `${type} ${count}`,
      type,
      key: type === 'PG' ? 'A' : '',
      maxScore: type === 'PG' ? 1 : 4,
    };
    onChange({ ...dataset, items: [...dataset.items, newItem] });
  };

  const removeItem = (id: string) => {
    if (dataset.items.length <= 1) return;
    onChange({
      ...dataset,
      items: dataset.items.filter((i) => i.id !== id),
      students: dataset.students.map((s) => {
        const copy = { ...s.responses };
        delete copy[id];
        return { ...s, responses: copy };
      }),
    });
  };

  const addStudent = () => {
    onChange({
      ...dataset,
      students: [
        ...dataset.students,
        { id: `s_${Date.now()}`, name: `Siswa ${dataset.students.length + 1}`, responses: {} },
      ],
    });
  };

  const removeStudent = (id: string) => {
    onChange({ ...dataset, students: dataset.students.filter((s) => s.id !== id) });
  };

  const updateStudentName = (id: string, name: string) => {
    onChange({
      ...dataset,
      students: dataset.students.map((s) => (s.id === id ? { ...s, name } : s)),
    });
  };

  const updateResponse = (studentId: string, itemId: string, val: string) => {
    onChange({
      ...dataset,
      students: dataset.students.map((s) =>
        s.id === studentId ? { ...s, responses: { ...s.responses, [itemId]: val } } : s,
      ),
    });
  };

  const handleUploadCsv = async (file?: File) => {
    if (!file) return;
    setCsvError('');
    setCsvInfo('');
    try {
      const text = await file.text();
      const parsed = parseCsvToAnalysis(text, dataset.kktp);
      onChange(parsed);
      setCsvInfo(`Berhasil memuat ${parsed.students.length} siswa dan ${parsed.items.length} butir soal dari CSV.`);
      setTab('ringkasan');
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Gagal membaca file CSV.');
    }
  };

  const handleDownloadTemplate = () => {
    const headers = ['Nama Siswa', 'PG 1', 'PG 2', 'PG 3', 'PG 4', 'Esai 1'];
    const rows = [
      ['KUNCI', 'B', 'A', 'C', 'D', '4'],
      ['Aulia Rahman', 'B', 'A', 'C', 'D', '4'],
      ['Bima Sakti', 'B', 'C', 'C', 'A', '3'],
      ['Citra Dewi', 'A', 'A', 'B', 'D', '2'],
    ];
    exportRowsToCsv('Template_Analisis_Butir_Soal.csv', headers, rows);
  };

  const handleExportResultCsv = () => {
    const headers = [
      'No',
      'Nama Siswa',
      'Skor Mentah',
      'Skor Maks',
      'Nilai Akhir',
      'Kelompok',
      'Status KKTP',
      'Rekomendasi Tindak Lanjut',
    ];
    const rows = summary.students.map((s, i) => [
      i + 1,
      s.student.name,
      s.totalRaw,
      s.maxTotal,
      s.finalScore,
      s.group,
      s.status,
      s.recommendation,
    ]);
    exportRowsToCsv(`Hasil_Analisis_Nilai_${dataset.kelas}.csv`, headers, rows);
  };

  const handleExportWord = () => {
    const body = `
      <h2 style="text-align:center;margin-bottom:2px;">LAPORAN ANALISIS BUTIR SOAL & REKAP NILAI</h2>
      <p style="text-align:center;margin-top:0;font-size:10pt;">${dataset.title} · Kelas ${dataset.kelas} · KKTP: ${dataset.kktp} · Tanggal: ${dataset.date}</p>
      <table>
        <tr><th>Jumlah Siswa</th><th>Rata-rata Kelas</th><th>Tertinggi / Terendah</th><th>Ketuntasan</th><th>Remedial</th></tr>
        <tr>
          <td style="text-align:center">${dataset.students.length}</td>
          <td style="text-align:center">${summary.classAvg}</td>
          <td style="text-align:center">${summary.highest} / ${summary.lowest}</td>
          <td style="text-align:center">${summary.passCount} siswa (${summary.passRate}%)</td>
          <td style="text-align:center">${summary.remedialCount} siswa</td>
        </tr>
      </table>
      <h3>A. Analisis Kualitas Butir Soal</h3>
      <table>
        <thead><tr><th>Butir</th><th>Tipe</th><th>Kunci / Maks</th><th>Tingkat Kesukaran (P)</th><th>Daya Pembeda (D)</th><th>Kualitas Pengecoh</th></tr></thead>
        <tbody>${summary.items
          .map(
            (it) => `<tr><td>${it.item.label}</td><td>${it.item.type}</td><td>${it.item.type === 'PG' ? it.item.key : `Maks ${it.item.maxScore}`}</td><td>${it.correctOrAvgRatio.toFixed(2)} (${it.difficultyLabel})</td><td>${it.discriminationIndex.toFixed(2)} (${it.discriminationLabel})</td><td>${it.distractorSummary}</td></tr>`,
          )
          .join('')}</tbody>
      </table>
      <h3>B. Rekap Nilai & Rekomendasi Tindak Lanjut Siswa</h3>
      <table>
        <thead><tr><th>No</th><th>Nama Siswa</th><th>Skor</th><th>Nilai</th><th>Status</th><th>Tindak Lanjut</th></tr></thead>
        <tbody>${summary.students
          .map(
            (s, i) => `<tr><td>${i + 1}</td><td>${s.student.name}</td><td>${s.totalRaw}/${s.maxTotal}</td><td><strong>${s.finalScore}</strong></td><td>${s.status}</td><td>${s.recommendation}</td></tr>`,
          )
          .join('')}</tbody>
      </table>
    `;
    exportHtmlToWord(`Laporan_Analisis_Butir_Soal_${dataset.kelas}`, body, profile);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Analisis Butir Soal & Nilai Siswa
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Perhitungan statistik pendidikan otomatis di perangkat Anda (tanpa AI): Tingkat Kesukaran, Daya Pembeda, Pengecoh, dan Remedial/Pengayaan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Template CSV
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload CSV
          </button>
          <button
            type="button"
            onClick={() => onChange(SAMPLE_ANALYSIS_DATASET)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Data Contoh
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              handleUploadCsv(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {csvError && (
        <div className="no-print flex items-center gap-2 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md px-4 py-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{csvError}</span>
        </div>
      )}
      {csvInfo && (
        <div className="no-print text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-4 py-2.5">
          {csvInfo}
        </div>
      )}

      {/* Assessment metadata bar */}
      <section className="no-print bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="block lg:col-span-2">
          <span className="text-xs font-medium text-slate-600">Nama Asesmen</span>
          <input
            type="text"
            value={dataset.title}
            onChange={(e) => updateMeta('title', e.target.value)}
            className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Kelas</span>
          <input
            type="text"
            value={dataset.kelas}
            onChange={(e) => updateMeta('kelas', e.target.value)}
            className="mt-1 w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-slate-600">Batas Nilai KKTP</span>
          <input
            type="number"
            min={0}
            max={100}
            value={dataset.kktp}
            onChange={(e) => updateMeta('kktp', Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            className="mt-1 w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md"
          />
        </label>
      </section>

      {/* Tabs + Export Actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {[
            { id: 'ringkasan', label: 'Ringkasan & Grafik' },
            { id: 'input', label: 'Input Tabel Nilai' },
            { id: 'butir', label: 'Analisis Butir & Pengecoh' },
            { id: 'siswa', label: 'Remedial & Pengayaan' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as AnalysisTab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onForceSave && (
            <button
              type="button"
              onClick={() => {
                onForceSave();
                setSavedNotice(true);
                window.setTimeout(() => setSavedNotice(false), 2200);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
            >
              {savedNotice ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Save className="w-3.5 h-3.5" />}
              {savedNotice ? 'Data Tersimpan' : 'Simpan Data'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportResultCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Export Nilai (.csv)
          </button>
          <button
            type="button"
            onClick={handleExportWord}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Export Word (.doc)
          </button>
          <button
            type="button"
            onClick={() => printElementDocument(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-amber-300" />
            Cetak Laporan PDF
          </button>
        </div>
      </div>

      {/* Ringkasan & Grafik */}
      {tab === 'ringkasan' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-4">
              <div className="text-xs text-slate-500">Rata-rata Kelas</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {summary.classAvg}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">SD: {summary.stdDev}</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Tertinggi / Terendah</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {summary.highest} <span className="text-sm font-normal text-slate-400">/ {summary.lowest}</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{dataset.students.length} siswa</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Tuntas (≥ {dataset.kktp})</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {summary.passCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{summary.passRate}% ketuntasan</div>
            </div>
            <div className="p-4">
              <div className="text-xs text-slate-500">Perlu Remedial</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                {summary.remedialCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Skor di bawah KKTP</div>
            </div>
            <div className="p-4 col-span-2 lg:col-span-1">
              <div className="text-xs text-slate-500">Butir Perlu Revisi</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {summary.items.filter((i) => i.discriminationIndex < 0.2).length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Dari {dataset.items.length} butir soal</div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Sebaran Nilai Kelas</h2>
                <p className="text-xs text-slate-500 mt-0.5">Distribusi frekuensi nilai akhir (skala 0–100) · Batas KKTP: {dataset.kktp}</p>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.distribution} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="range" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val) => [`${val} siswa`, 'Jumlah']}
                    contentStyle={{ fontSize: 12, borderRadius: 6, border: '1px solid #cbd5e1' }}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={56}>
                    {summary.distribution.map((entry) => {
                      const lowerBound = Number(entry.range.split('-')[0]);
                      const color = lowerBound >= dataset.kktp ? '#0f1f4b' : '#d97706';
                      return <Cell key={entry.range} fill={color} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span>Warna biru tua: rentang nilai tuntas</span>
              <span>·</span>
              <span>Warna emas/amber: rentang perlu remedial</span>
            </div>
          </section>

          {/* Compact Item Summary */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Ringkasan Kualitas Butir Soal</h2>
              <button
                type="button"
                onClick={() => setTab('butir')}
                className="text-xs font-medium text-[#0f1f4b] hover:underline cursor-pointer"
              >
                Lihat detail pengecoh
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Butir</th>
                    <th className="px-3 py-2.5 text-left">Tipe</th>
                    <th className="px-3 py-2.5 text-center">Kunci / Maks</th>
                    <th className="px-3 py-2.5 text-left">Tingkat Kesukaran (P)</th>
                    <th className="px-3 py-2.5 text-left">Daya Pembeda (D)</th>
                    <th className="px-4 py-2.5 text-left">Kualitas Pengecoh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.items.map((st) => (
                    <tr key={st.item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{st.item.label}</td>
                      <td className="px-3 py-2.5 text-slate-600">{st.item.type}</td>
                      <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                        {st.item.type === 'PG' ? st.item.key : `Maks ${st.item.maxScore}`}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        {st.correctOrAvgRatio.toFixed(2)}{' '}
                        <span className="font-sans text-slate-600">· {st.difficultyLabel}</span>
                      </td>
                      <td
                        className={`px-3 py-2.5 font-mono tabular-nums ${
                          st.discriminationIndex < 0.2 ? 'text-red-700 font-semibold' : 'text-slate-800'
                        }`}
                      >
                        {st.discriminationIndex.toFixed(2)}{' '}
                        <span className="font-sans font-normal">· {st.discriminationLabel}</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{st.distractorSummary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Manual Input Table */}
      {tab === 'input' && (
        <section className="no-print bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
              Isi jawaban huruf (<span className="font-mono">A/B/C/D/E</span>) untuk soal PG, atau skor numerik untuk soal Esai.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => addItem('PG')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah PG
              </button>
              <button
                type="button"
                onClick={() => addItem('Esai')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Esai
              </button>
              <button
                type="button"
                onClick={addStudent}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Siswa
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 text-left min-w-[180px] sticky left-0 bg-slate-100 z-10">
                    Nama Siswa / Kunci
                  </th>
                  {dataset.items.map((it, idx) => (
                    <th key={it.id} className="px-2 py-2 text-center min-w-[82px]">
                      <div className="flex items-center justify-center gap-1">
                        <input
                          type="text"
                          value={it.label}
                          onChange={(e) => updateItem(idx, { label: e.target.value })}
                          className="w-14 text-center font-semibold bg-transparent border-b border-transparent focus:border-slate-500 focus:outline-none text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => removeItem(it.id)}
                          title="Hapus soal"
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="mt-1 flex items-center justify-center gap-1">
                        {it.type === 'PG' ? (
                          <input
                            type="text"
                            maxLength={1}
                            title="Kunci Jawaban"
                            value={it.key}
                            onChange={(e) => updateItem(idx, { key: e.target.value.toUpperCase() })}
                            className="w-9 text-center font-mono text-[11px] px-1 py-0.5 border border-amber-300 bg-amber-50 rounded"
                          />
                        ) : (
                          <input
                            type="number"
                            min={1}
                            title="Skor Maksimal Esai"
                            value={it.maxScore}
                            onChange={(e) => updateItem(idx, { maxScore: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-11 text-center font-mono text-[11px] px-1 py-0.5 border border-blue-200 bg-blue-50 rounded"
                          />
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right min-w-[68px]">Nilai</th>
                  <th className="px-2 py-2 w-9" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.students.map(({ student, finalScore }) => (
                  <tr key={student.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-1.5 sticky left-0 bg-white z-10 border-r border-slate-100">
                      <input
                        type="text"
                        value={student.name}
                        onChange={(e) => updateStudentName(student.id, e.target.value)}
                        className="w-full text-xs text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-[#0f1f4b] rounded px-1.5 py-1 focus:outline-none"
                      />
                    </td>
                    {dataset.items.map((it) => {
                      const val = student.responses[it.id] || '';
                      return (
                        <td key={it.id} className="px-1.5 py-1.5 text-center">
                          <input
                            type="text"
                            value={val}
                            placeholder={it.type === 'PG' ? '-' : '0'}
                            onChange={(e) =>
                              updateResponse(
                                student.id,
                                it.id,
                                it.type === 'PG' ? e.target.value.toUpperCase().slice(0, 1) : e.target.value,
                              )
                            }
                            className="w-12 text-center font-mono tabular-nums text-xs border border-slate-200 rounded px-1 py-1 focus:outline-none focus:border-[#0f1f4b]"
                          />
                        </td>
                      );
                    })}
                    <td
                      className={`px-3 py-1.5 text-right font-mono tabular-nums font-semibold ${
                        finalScore >= dataset.kktp ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {finalScore}
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeStudent(student.id)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={`Hapus ${student.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Detail Distractor Analysis */}
      {tab === 'butir' && (
        <section className="space-y-4">
          {summary.items.map((st) => (
            <div key={st.item.id} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 print-avoid-break">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {st.item.label} · {st.item.type}
                  {st.item.type === 'PG' ? ` (Kunci: ${st.item.key})` : ` (Skor Maksimal: ${st.item.maxScore})`}
                </h3>
                <div className="text-xs text-slate-600 font-mono tabular-nums">
                  P = {st.correctOrAvgRatio.toFixed(2)} ({st.difficultyLabel}) · D = {st.discriminationIndex.toFixed(2)} ({st.discriminationLabel})
                </div>
              </div>
              {st.item.type === 'PG' ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border border-slate-200">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 text-left">Opsi</th>
                        <th className="px-3 py-2 text-right">Total Pemilih</th>
                        <th className="px-3 py-2 text-right">Persentase</th>
                        <th className="px-3 py-2 text-right">Kel. Atas</th>
                        <th className="px-3 py-2 text-right">Kel. Bawah</th>
                        <th className="px-3 py-2 text-left">Evaluasi Fungsi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {st.distractors.map((d) => (
                        <tr key={d.option} className={d.isKey ? 'bg-emerald-50/50' : ''}>
                          <td className="px-3 py-2 font-mono font-semibold">{d.option}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{d.countAll}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{d.pctAll}%</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{d.countUpper}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">{d.countLower}</td>
                          <td className={`px-3 py-2 ${d.isKey ? 'text-emerald-800 font-semibold' : d.quality.includes('Kurang') || d.quality.includes('Revisi') ? 'text-amber-700' : 'text-slate-700'}`}>
                            {d.quality}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Butir soal Esai dievaluasi berdasarkan rasio rata-rata skor terhadap skor maksimal (P) dan selisih capaian kelompok atas dibanding kelompok bawah (D).
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Student Remedial & Enrichment Table */}
      {tab === 'siswa' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Rekap Nilai & Rekomendasi Tindak Lanjut (KKTP: {dataset.kktp})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-center w-10">No</th>
                  <th className="px-4 py-2.5 text-left">Nama Siswa</th>
                  <th className="px-3 py-2.5 text-right">Skor Mentah</th>
                  <th className="px-3 py-2.5 text-right">Nilai Akhir</th>
                  <th className="px-3 py-2.5 text-center">Kelompok</th>
                  <th className="px-3 py-2.5 text-left">Status Ketuntasan</th>
                  <th className="px-4 py-2.5 text-left">Rekomendasi Tindak Lanjut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.students.map((s, idx) => (
                  <tr key={s.student.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 text-center font-mono tabular-nums">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{s.student.name}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {s.totalRaw} / {s.maxTotal}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold text-slate-900">
                      {s.finalScore}
                    </td>
                    <td className="px-3 py-2.5 text-center text-slate-600">{s.group}</td>
                    <td
                      className={`px-3 py-2.5 font-semibold ${
                        s.status.startsWith('Tuntas') ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {s.status}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{s.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Print-only Full Report Sheet */}
      <div className="print-only a4-sheet">
        <Letterhead profile={profile} />
        <h2 className="text-center text-base font-bold uppercase mb-2">
          Laporan Analisis Butir Soal &amp; Rekap Nilai
        </h2>
        <div className="mb-4 border-t border-b border-slate-300 py-2 font-sans text-[11px] text-slate-800 grid grid-cols-2 gap-x-8 gap-y-0.5">
          <div><span className="text-slate-600">Nama Guru:</span> <strong>{profile.namaGuru || '-'}</strong></div>
          <div><span className="text-slate-600">Asesmen:</span> {dataset.title}</div>
          <div><span className="text-slate-600">NIP / NUPTK:</span> <span className="font-mono">{profile.nipGuru || '-'}</span></div>
          <div><span className="text-slate-600">Kelas / KKTP:</span> {dataset.kelas} / {dataset.kktp} · Rata-rata {summary.classAvg}</div>
        </div>
        <h3 className="text-sm font-bold mb-1">A. Kualitas Butir Soal</h3>
        <table className="w-full border-collapse border border-slate-400 text-[11px] mb-4">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 px-2 py-1">Butir</th>
              <th className="border border-slate-400 px-2 py-1">Tipe</th>
              <th className="border border-slate-400 px-2 py-1">Kunci/Maks</th>
              <th className="border border-slate-400 px-2 py-1">Kesukaran (P)</th>
              <th className="border border-slate-400 px-2 py-1">Daya Pembeda (D)</th>
              <th className="border border-slate-400 px-2 py-1">Pengecoh</th>
            </tr>
          </thead>
          <tbody>
            {summary.items.map((st) => (
              <tr key={st.item.id}>
                <td className="border border-slate-400 px-2 py-1">{st.item.label}</td>
                <td className="border border-slate-400 px-2 py-1">{st.item.type}</td>
                <td className="border border-slate-400 px-2 py-1 text-center">{st.item.type === 'PG' ? st.item.key : st.item.maxScore}</td>
                <td className="border border-slate-400 px-2 py-1">{st.correctOrAvgRatio.toFixed(2)} ({st.difficultyLabel})</td>
                <td className="border border-slate-400 px-2 py-1">{st.discriminationIndex.toFixed(2)} ({st.discriminationLabel})</td>
                <td className="border border-slate-400 px-2 py-1">{st.distractorSummary}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="text-sm font-bold mb-1">B. Nilai & Tindak Lanjut Siswa</h3>
        <table className="w-full border-collapse border border-slate-400 text-[11px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-400 px-2 py-1">No</th>
              <th className="border border-slate-400 px-2 py-1">Nama Siswa</th>
              <th className="border border-slate-400 px-2 py-1">Skor</th>
              <th className="border border-slate-400 px-2 py-1">Nilai</th>
              <th className="border border-slate-400 px-2 py-1">Status</th>
              <th className="border border-slate-400 px-2 py-1">Rekomendasi</th>
            </tr>
          </thead>
          <tbody>
            {summary.students.map((s, idx) => (
              <tr key={s.student.id}>
                <td className="border border-slate-400 px-2 py-1 text-center">{idx + 1}</td>
                <td className="border border-slate-400 px-2 py-1">{s.student.name}</td>
                <td className="border border-slate-400 px-2 py-1 text-center">{s.totalRaw}/{s.maxTotal}</td>
                <td className="border border-slate-400 px-2 py-1 text-center font-bold">{s.finalScore}</td>
                <td className="border border-slate-400 px-2 py-1">{s.status}</td>
                <td className="border border-slate-400 px-2 py-1">{s.recommendation}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <SignatureBlock profile={profile} />
      </div>
    </div>
  );
}
