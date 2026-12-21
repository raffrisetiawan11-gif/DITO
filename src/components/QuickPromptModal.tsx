import React, { useEffect, useState } from 'react';
import { Copy, Check, X, Sparkles, RotateCcw } from 'lucide-react';
import { copyPlainText } from '../utils/exporters';

interface QuickPromptModalProps {
  open: boolean;
  title: string;
  initialPrompt: string;
  onClose: () => void;
  onSaveToArchive?: (editedPrompt: string) => void;
}

const QUICK_CHIPS = [
  'Sederhanakan kosakata agar sesuai kemampuan siswa SMP reguler.',
  'Tambahkan versi bilingual (Bahasa Inggris - Bahasa Indonesia) pada instruksi.',
  'Perbanyak pertanyaan bernalar kritis / HOTS (C4–C6).',
  'Sajikan hasil akhir dalam tabel rapi agar mudah disalin ke Word.',
  'Sertakan kunci jawaban dan pembahasan singkat di bagian akhir.',
];

export function QuickPromptModal({
  open,
  title,
  initialPrompt,
  onClose,
  onSaveToArchive,
}: QuickPromptModalProps) {
  const [promptText, setPromptText] = useState(initialPrompt);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (open) {
      setPromptText(initialPrompt);
      setCopied(false);
      setSaved(false);
    }
  }, [open, initialPrompt]);

  if (!open) return null;

  const handleCopy = async () => {
    await copyPlainText(promptText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const appendChip = (chip: string) => {
    setPromptText((prev) => `${prev.trim()}\n- ${chip}`);
  };

  const handleSave = () => {
    if (!onSaveToArchive) return;
    onSaveToArchive(promptText);
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]">
      <div className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0c1a3f] to-[#1e3a8a] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-amber-300" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">{title}</h3>
              <p className="text-[11px] text-blue-100 truncate">
                Edit prompt seperlunya, lalu salin dan tempelkan ke aplikasi Gemini.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-600 block">
              Tambahkan instruksi cepat (klik untuk menambahkan):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => appendChip(chip)}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-indigo-200 bg-indigo-50/60 text-indigo-800 hover:bg-indigo-100 cursor-pointer text-left"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          <textarea
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            rows={14}
            className="w-full p-3.5 text-xs sm:text-[13px] font-mono leading-relaxed border border-slate-300 rounded-xl bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>{promptText.length} karakter · Siap diedit bebas</span>
            <button
              type="button"
              onClick={() => setPromptText(initialPrompt)}
              className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0f1f4b] font-medium cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Kembalikan ke template awal
            </button>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
          {onSaveToArchive && (
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {saved ? <Check className="w-4 h-4 text-emerald-600" /> : null}
              {saved ? 'Tersimpan di Arsip' : 'Simpan ke Arsip'}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-[#0f1f4b] text-white hover:bg-[#19306e]'
            }`}
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4 text-amber-300" />}
            {copied ? 'Tersalin! Tempel ke Gemini' : 'Salin Prompt'}
          </button>
        </div>
      </div>
    </div>
  );
}
