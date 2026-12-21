import React, { useEffect, useState } from 'react';
import { X, Sparkles, Save, Play, AlertCircle, UserCheck } from 'lucide-react';
import type { CustomGameData, CustomGameKind } from '../types';
import type { TeacherAccount } from '../utils/teachersData';

export const CUSTOM_GAME_TYPE_OPTIONS: Array<{
  value: CustomGameKind;
  label: string;
  badgeClass: string;
}> = [
  {
    value: 'ai_game_master',
    label: 'AI Game Master (Chat Interaktif)',
    badgeClass: 'bg-pink-50 text-pink-700 border-pink-200',
  },
  {
    value: 'multiple_choice',
    label: 'Multiple Choice Quiz',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    value: 'word_scramble',
    label: 'Word Scramble',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    value: 'flashcards',
    label: 'Flashcards',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  {
    value: 'roleplay',
    label: 'Roleplay / Simulasi',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    value: 'ice_breaking',
    label: 'Tebak Kata / Ice Breaking',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
];

export function getCustomGameTypeMeta(kind: CustomGameKind) {
  return (
    CUSTOM_GAME_TYPE_OPTIONS.find((opt) => opt.value === kind) || CUSTOM_GAME_TYPE_OPTIONS[0]
  );
}

const RULE_TEMPLATES: Array<{
  label: string;
  title: string;
  gameType: CustomGameKind;
  instructions: string;
}> = [
  {
    label: 'Kuis Grammar',
    title: 'Simple Past Tense Quiz Battle',
    gameType: 'multiple_choice',
    instructions:
      'Buat 5 soal pilihan ganda (A-D) tentang Simple Past Tense (regular & irregular verbs seperti went, ate, played, watched, visited) untuk siswa SMP. Berikan 1 soal per ronde, skor +10 XP tiap jawaban benar, dan jelaskan alasan grammar secara singkat dalam campuran Inggris & Bahasa Indonesia.',
  },
  {
    label: 'Roleplay Kantin',
    title: 'School Canteen Ordering Challenge',
    gameType: 'roleplay',
    instructions:
      'Berperanlah sebagai penjaga kantin sekolah yang ramah dan lucu. Siswa adalah pembeli yang memesan makanan/minuman (fried rice, iced tea, noodles, juice) dalam Bahasa Inggris selama 4 giliran. Berikan +10 XP jika siswa memakai ungkapan sopan (please, excuse me, thank you) dan 1 tips singkat agar kalimatnya makin natural.',
  },
  {
    label: 'Tebak Kosakata',
    title: 'Classroom Mystery Word',
    gameType: 'ice_breaking',
    instructions:
      'Pilih 1 benda sekolah atau aktivitas harian secara rahasia tiap ronde (total 5 ronde). Berikan 3 petunjuk lucu dalam Bahasa Inggris sederhana (level A2). Jika siswa bingung atau mengetik "hint", beri bantuan singkat dalam Bahasa Indonesia. Beri +10 XP tiap tebakan benar.',
  },
];

interface CustomGameModalProps {
  open: boolean;
  activeTeacher: TeacherAccount;
  editingGame?: { docId: string; data: CustomGameData } | null;
  onClose: () => void;
  onSave: (data: CustomGameData, options: { docId?: string; playNow: boolean }) => void;
}

function detectGrade(subjectGrade: string): string {
  const match = subjectGrade.match(/\b([789])\b/);
  if (match) return match[1];
  if (/\bix\b/i.test(subjectGrade)) return '9';
  if (/\bviii\b/i.test(subjectGrade)) return '8';
  if (/\bvii\b/i.test(subjectGrade)) return '7';
  return '8';
}

export function CustomGameModal({
  open,
  activeTeacher,
  editingGame = null,
  onClose,
  onSave,
}: CustomGameModalProps) {
  const [title, setTitle] = useState('');
  const [subjectGrade, setSubjectGrade] = useState('Bahasa Inggris · Kelas 8');
  const [gameType, setGameType] = useState<CustomGameKind>('ai_game_master');
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingGame) {
      setTitle(editingGame.data.title);
      setSubjectGrade(editingGame.data.subjectGrade);
      setGameType(editingGame.data.gameType);
      setInstructions(editingGame.data.instructions);
    } else {
      setTitle('');
      setSubjectGrade('Bahasa Inggris · Kelas 8');
      setGameType('ai_game_master');
      setInstructions('');
    }
    setError('');
  }, [open, editingGame]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = (playNow: boolean) => {
    const cleanTitle = title.trim();
    const cleanSubject = subjectGrade.trim();
    const cleanInstructions = instructions.trim();

    if (!cleanTitle) {
      setError('Judul game wajib diisi.');
      return;
    }
    if (!cleanSubject) {
      setError('Mapel / Kelas wajib diisi.');
      return;
    }
    if (cleanInstructions.length < 15) {
      setError('Materi / Aturan Main minimal 15 karakter agar AI bisa menjalankan game dengan baik.');
      return;
    }

    setError('');
    const payload: CustomGameData = {
      kind: 'custom_game',
      ownerId: activeTeacher.id,
      ownerName: activeTeacher.fullName,
      title: cleanTitle,
      subjectGrade: cleanSubject,
      grade: detectGrade(cleanSubject),
      gameType,
      instructions: cleanInstructions,
    };

    onSave(payload, {
      docId: editingGame?.docId,
      playNow,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs p-3 sm:p-5 flex items-center justify-center overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto animate-game-fade-up">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0c1a3f] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-pink-400 to-rose-600 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold truncate">
                {editingGame ? 'Edit Game Kustom' : 'Buat Game Baru'}
              </h2>
              <p className="text-[11px] text-amber-200/90 truncate">
                Susun media/game versi Anda sendiri — AI akan mengikuti instruksi Anda saat dimainkan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Owner badge */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Tersimpan khusus di akun: <strong>{activeTeacher.fullName}</strong> (tidak mengganggu akun guru lain)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="custom-game-title" className="block text-xs font-bold text-slate-700">
                Judul Game <span className="text-rose-500">*</span>
              </label>
              <input
                id="custom-game-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Simple Past Tense Mission"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="custom-game-subject" className="block text-xs font-bold text-slate-700">
                Mapel / Kelas <span className="text-rose-500">*</span>
              </label>
              <input
                id="custom-game-subject"
                type="text"
                value={subjectGrade}
                onChange={(e) => setSubjectGrade(e.target.value)}
                placeholder="Contoh: Bahasa Inggris · Kelas 8"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
              />
              <div className="flex flex-wrap gap-1 pt-0.5">
                {['7', '8', '9'].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSubjectGrade(`Bahasa Inggris · Kelas ${g}`)}
                    className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Kelas {g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="custom-game-type" className="block text-xs font-bold text-slate-700">
              Jenis Game <span className="text-rose-500">*</span>
            </label>
            <select
              id="custom-game-type"
              value={gameType}
              onChange={(e) => setGameType(e.target.value as CustomGameKind)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
            >
              {CUSTOM_GAME_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="custom-game-rules" className="block text-xs font-bold text-slate-700">
                Materi / Aturan Main <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] text-slate-500">Contoh cepat:</span>
                {RULE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      if (!title.trim()) setTitle(tpl.title);
                      setGameType(tpl.gameType);
                      setInstructions(tpl.instructions);
                    }}
                    className="px-2 py-0.5 rounded-md bg-pink-50 border border-pink-200 text-pink-700 text-[10px] font-semibold hover:bg-pink-100 cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              id="custom-game-rules"
              rows={5}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Tuliskan topik, kosakata target, jumlah ronde, aturan skor/XP, peran AI, dan bahasa yang digunakan saat bermain..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500 leading-relaxed resize-y"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => submit(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0c1a3f] text-white text-xs sm:text-sm font-bold hover:bg-[#19306e] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Simpan Game
          </button>
          <button
            type="button"
            onClick={() => submit(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs sm:text-sm font-bold hover:from-pink-600 hover:to-rose-700 shadow-xs cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Simpan &amp; Mainkan
          </button>
        </div>
      </div>
    </div>
  );
}
