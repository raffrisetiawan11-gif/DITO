import React, { useEffect, useState } from 'react';
import { Copy, Check, RotateCcw, Save, Sparkles, X } from 'lucide-react';
import { copyPlainText } from '../utils/exporters';

const QUICK_CHIPS = [
  'Sederhanakan kosakata agar sesuai kemampuan siswa SMP reguler.',
  'Tambahkan versi bilingual (Bahasa Inggris - Bahasa Indonesia) pada instruksi.',
  'Perbanyak pertanyaan bernalar kritis / HOTS (C4–C6).',
  'Sajikan hasil akhir dalam tabel rapi agar mudah disalin ke Word.',
  'Sertakan kunci jawaban dan pembahasan singkat di bagian akhir.',
];

interface InlinePromptPanelProps {
  open: boolean;
  title: string;
  generatedPrompt: string;
  customPrompt?: string | null;
  onCustomPromptChange?: (value: string | null) => void;
  onClose: () => void;
  onSaveToArchive?: (promptText: string) => void;
}

export function InlinePromptPanel({
  open,
  title,
  generatedPrompt,
  customPrompt,
  onCustomPromptChange,
  onClose,
  onSaveToArchive,
}: InlinePromptPanelProps) {
  const [localOverride, setLocalOverride] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const isControlled = onCustomPromptChange !== undefined;
  const activeOverride = isControlled ? customPrompt ?? null : localOverride;
  const promptText = activeOverride !== null ? activeOverride : generatedPrompt;

  const setPromptValue = (next: string | null) => {
    if (isControlled) {
      onCustomPromptChange(next);
    } else {
      setLocalOverride(next);
    }
  };

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setSaved(false);
    }
  }, [open]);

  if (!open) return null;

  const handleCopy = async () => {
    await copyPlainText(promptText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const handleSave = () => {
    if (!onSaveToArchive) return;
    onSaveToArchive(promptText);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  };

  return (
    <div className="no-print rounded-xl border border-violet-200 bg-violet-50/40 overflow-hidden shadow-xs">
      <div className="px-4 py-3 bg-gradient-to-r from-[#0c1a3f] to-[#312e81] text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate">{title}</div>
            <div className="text-[11px] text-indigo-100 truncate">
              Prompt diperbarui otomatis dari form di atas. Anda bisa mengedit sebelum menyalin ke Gemini.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel prompt"
          className="p-1.5 rounded-lg text-indigo-100 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 space-y-3">
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold text-slate-600 block">
            Tambahkan instruksi cepat:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setPromptValue(`${promptText.trim()}\n- ${chip}`)}
                className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-violet-200 bg-white text-violet-900 hover:bg-violet-100 cursor-pointer text-left"
              >
                + {chip}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={promptText}
          onChange={(e) => setPromptValue(e.target.value)}
          rows={11}
          className="w-full p-3.5 text-xs sm:text-[13px] font-mono leading-relaxed border border-violet-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
            <span className="font-mono tabular-nums">{promptText.length} karakter</span>
            {activeOverride !== null && (
              <button
                type="button"
                onClick={() => setPromptValue(null)}
                className="inline-flex items-center gap-1 text-violet-800 hover:text-[#0f1f4b] font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset ke otomatis
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onSaveToArchive && (
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {saved ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Save className="w-3.5 h-3.5" />}
                {saved ? 'Tersimpan di Arsip' : 'Simpan Prompt'}
              </button>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0f1f4b] text-white hover:bg-[#19306e]'
              }`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-amber-300" />}
              {copied ? 'Prompt Tersalin!' : 'Salin Prompt'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
