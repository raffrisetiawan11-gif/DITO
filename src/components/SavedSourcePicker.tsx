import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Plus, X, Check } from 'lucide-react';
import type { SavedDocument } from '../types';
import { extractSavedMateriOptions, extractSavedTpOptions } from '../utils/docPickers';

interface MateriPickerProps {
  documents: SavedDocument[];
  kelas: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
}

export function MateriFieldWithPicker({
  documents,
  kelas,
  value,
  onChange,
  label = 'Topik / Materi Bahasa Inggris',
  placeholder = 'Tulis topik manual atau pilih dari perangkat tersimpan...',
}: MateriPickerProps) {
  const [sourceMode, setSourceMode] = useState<'manual' | 'saved'>('manual');
  const kelasOptions = useMemo(
    () => extractSavedMateriOptions(documents, kelas),
    [documents, kelas],
  );
  const allCount = useMemo(() => extractSavedMateriOptions(documents).length, [documents]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setSourceMode('manual')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
              sourceMode === 'manual'
                ? 'bg-white text-[#0f1f4b] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Input Manual
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('saved')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
              sourceMode === 'saved'
                ? 'bg-white text-[#0f1f4b] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hasil AI Kls {kelas} ({kelasOptions.length})
          </button>
        </div>
      </div>

      {sourceMode === 'saved' && (
        <div className="space-y-1.5">
          {kelasOptions.length === 0 ? (
            <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-lg px-3 py-2.5">
              Belum ada materi tersimpan khusus <span className="font-semibold text-slate-700">Kelas {kelas}</span>
              {allCount > 0 ? ` (tersedia ${allCount} materi di kelas lain)` : ''}. Buat dulu perangkat/modul/LKPD Kelas {kelas} atau gunakan{' '}
              <button type="button" onClick={() => setSourceMode('manual')} className="font-semibold text-[#0f1f4b] underline cursor-pointer">Input Manual</button>.
            </div>
          ) : (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  onChange(e.target.value);
                }
              }}
              className="w-full min-h-[40px] px-3 py-2 text-sm border border-indigo-200 rounded-lg bg-indigo-50/40 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
            >
              <option value="">-- Pilih materi khusus Kelas {kelas} ({kelasOptions.length} tersedia) --</option>
              {kelasOptions.map((opt) => (
                <option key={opt.id} value={opt.value}>
                  {opt.label} · [{opt.sourceLabel}]
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <input
        type="text"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-[40px] px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
      />
    </div>
  );
}

interface TpFieldWithPickerProps {
  documents: SavedDocument[];
  kelas: string;
  selectedTps: string[];
  onChangeTps: (tps: string[]) => void;
  label?: string;
}

export function TpFieldWithPicker({
  documents,
  kelas,
  selectedTps,
  onChangeTps,
  label = 'Tujuan Pembelajaran (TP) — Opsional, dari Hasil AI atau Isi Sendiri',
}: TpFieldWithPickerProps) {
  const [openPicker, setOpenPicker] = useState(false);
  const [manualDraft, setManualDraft] = useState('');
  const [filterText, setFilterText] = useState('');

  const kelasOptions = useMemo(
    () => extractSavedTpOptions(documents, kelas),
    [documents, kelas],
  );
  const allCount = useMemo(() => extractSavedTpOptions(documents).length, [documents]);

  const filteredOptions = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return kelasOptions;
    return kelasOptions.filter(
      (o) =>
        o.text.toLowerCase().includes(q) ||
        (o.kode && o.kode.toLowerCase().includes(q)) ||
        (o.materi && o.materi.toLowerCase().includes(q)) ||
        o.sourceLabel.toLowerCase().includes(q),
    );
  }, [filterText, kelasOptions]);

  const toggleTp = (text: string) => {
    if (selectedTps.includes(text)) {
      onChangeTps(selectedTps.filter((x) => x !== text));
    } else {
      onChangeTps([...selectedTps, text]);
    }
  };

  const addManualTp = () => {
    const clean = manualDraft.trim();
    if (!clean) return;
    if (!selectedTps.includes(clean)) {
      onChangeTps([...selectedTps, clean]);
    }
    setManualDraft('');
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-[#0f1f4b]" />
          {label}
        </span>
        <button
          type="button"
          onClick={() => setOpenPicker((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg border border-indigo-200 bg-white text-[#0f1f4b] hover:bg-indigo-50 cursor-pointer"
        >
          <span>Pilih TP Kls {kelas} ({kelasOptions.length})</span>
          {openPicker ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Picker panel from saved documents */}
      {openPicker && (
        <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2.5">
          {kelasOptions.length === 0 ? (
            <p className="text-xs text-slate-500 py-1">
              Belum ada TP tersimpan khusus <span className="font-semibold text-slate-700">Kelas {kelas}</span>
              {allCount > 0 ? ` (tersedia ${allCount} TP di kelas lain)` : ''}. Buat dulu perangkat (ATP/KKTP), Modul Ajar, atau LKPD Kelas {kelas}, atau ketik TP secara manual di bawah.
            </p>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <input
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder={`Cari TP Kelas ${kelas}, kode TP, atau materi...`}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20"
                />
                <span className="text-[11px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-md whitespace-nowrap shrink-0">
                  Khusus Kelas {kelas} ({filteredOptions.length})
                </span>
              </div>
              {filteredOptions.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Tidak ada TP Kelas {kelas} yang cocok dengan pencarian &ldquo;{filterText}&rdquo;.
                </p>
              ) : (
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                  {filteredOptions.map((opt) => {
                    const checked = selectedTps.includes(opt.text);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleTp(opt.text)}
                        className={`w-full text-left px-2.5 py-2 flex items-start gap-2.5 transition-colors cursor-pointer ${
                          checked ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[#0f1f4b] border-[#0f1f4b] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs text-slate-900 leading-snug">
                            {opt.kode && (
                              <span className="font-mono font-semibold text-[#0f1f4b] mr-1.5">
                                [{opt.kode}]
                              </span>
                            )}
                            {opt.text}
                          </span>
                          <span className="block text-[10px] text-slate-500 mt-0.5">
                            {opt.sourceLabel}
                            {opt.materi ? ` · ${opt.materi}` : ''}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Manual TP input */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={manualDraft}
          onChange={(e) => setManualDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addManualTp();
            }
          }}
          placeholder="Tulis TP sendiri lalu klik Tambah TP..."
          className="flex-1 min-h-[38px] px-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20"
        />
        <button
          type="button"
          onClick={addManualTp}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-slate-300 text-[#0f1f4b] hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah TP
        </button>
      </div>

      {/* Selected TP list */}
      {selectedTps.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {selectedTps.map((tp, idx) => (
            <div
              key={`${tp.slice(0, 20)}_${idx}`}
              className="flex items-start justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800"
            >
              <span className="leading-snug">
                <span className="font-mono font-semibold text-[#0f1f4b] mr-1.5">{idx + 1}.</span>
                {tp}
              </span>
              <button
                type="button"
                onClick={() => onChangeTps(selectedTps.filter((_, i) => i !== idx))}
                aria-label="Hapus TP"
                className="p-0.5 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
