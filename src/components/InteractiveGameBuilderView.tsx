import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useForceSaveListener } from '../utils/useAutoSave';
import { parseApiJsonResponse } from '../utils/apiResponse';
import {
  Gamepad2,
  Sparkles,
  Loader2,
  AlertCircle,
  RotateCcw,
  Save,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Lightbulb,
  Volume2,
  Trophy,
  Maximize2,
  Minimize2,
  Flame,
  SkipForward,
  Eraser,
  BookOpen,
  HelpCircle,
  Layers,
  MessageSquareText,
  Plus,
  Play,
  Pencil,
  Trash2,
  FolderHeart,
  Search,
} from 'lucide-react';
import type {
  CustomGameData,
  FlashcardItem,
  GameData,
  GameType,
  QuizQuestionItem,
  SavedDocument,
  ScrambleWordItem,
} from '../types';
import { MASCOT_IMAGE_URL, type TeacherAccount } from '../utils/teachersData';
import { GameMasterChat } from './GameMasterChat';
import { CustomGameModal, getCustomGameTypeMeta } from './CustomGameModal';

function isCustomGameData(data: SavedDocument['data']): data is CustomGameData {
  return Boolean(data && typeof data === 'object' && 'kind' in data && data.kind === 'custom_game');
}

interface InteractiveGameBuilderViewProps {
  activeTeacher: TeacherAccount;
  documents: SavedDocument[];
  initialDoc?: SavedDocument | null;
  onSaveDocument: (doc: SavedDocument) => void;
  onDeleteDocument: (id: string) => void;
}

const TOPIC_PRESETS = [
  'Simple Past Tense',
  'Descriptive Text',
  'Daily Routines',
  'Procedure Text',
  'Comparative Degree',
  'Food & Drink Vocabulary',
];

const GAME_TYPE_OPTIONS: Array<{
  value: GameType;
  label: string;
  shortLabel: string;
  desc: string;
  badgeClass: string;
}> = [
  {
    value: 'multiple_choice',
    label: 'Multiple Choice Quiz',
    shortLabel: 'Multiple Choice',
    desc: 'Kuis pilihan ganda A–D dengan skor langsung, streak, dan pembahasan.',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    value: 'word_scramble',
    label: 'Word Scramble',
    shortLabel: 'Word Scramble',
    desc: 'Susun ulang huruf acak menjadi kata Bahasa Inggris lengkap dengan clue & hint.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    value: 'flashcards',
    label: 'Flashcards',
    shortLabel: 'Flashcards',
    desc: 'Kartu bolak-balik 3D dengan audio pelafalan dan pelacakan penguasaan.',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
];

const QUESTION_COUNT_OPTIONS = [5, 8, 10, 12, 15];

function getGameTypeMeta(gameType: GameType) {
  return GAME_TYPE_OPTIONS.find((opt) => opt.value === gameType) || GAME_TYPE_OPTIONS[0];
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on unsupported browsers
  }
}

function buildResultFeedback(pct: number): { title: string; subtitle: string; badge: string } {
  if (pct >= 90) {
    return {
      title: 'Outstanding Work! 🌟',
      subtitle: 'Luar biasa! Hampir semua tantangan dijawab dengan sangat tepat.',
      badge: 'Master',
    };
  }
  if (pct >= 75) {
    return {
      title: 'Great Job! 🎉',
      subtitle: 'Bagus sekali! Penguasaan materi sudah sangat kuat.',
      badge: 'Great',
    };
  }
  if (pct >= 50) {
    return {
      title: 'Good Effort! 👍',
      subtitle: 'Sudah cukup baik! Ulangi sekali lagi untuk menaikkan skor.',
      badge: 'Keep Going',
    };
  }
  return {
    title: "Let's Practice Again! 💪",
    subtitle: 'Jangan menyerah! Pelajari pembahasan lalu mainkan kembali.',
    badge: 'Try Again',
  };
}

interface ScoreBadgeHeaderProps {
  currentIndex: number;
  total: number;
  score: number;
  streak?: number;
  label?: string;
}

function GameProgressHeader({
  currentIndex,
  total,
  score,
  streak = 0,
  label = 'Soal',
}: ScoreBadgeHeaderProps) {
  const safeTotal = Math.max(1, total);
  const progressPct = Math.min(100, Math.round(((currentIndex + 1) / safeTotal) * 100));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
          {label}{' '}
          <span className="font-mono tabular-nums text-slate-900">
            {Math.min(currentIndex + 1, safeTotal)} / {safeTotal}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {streak >= 2 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-100 border border-orange-200 text-orange-800 text-xs font-bold animate-game-pop">
              <Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-600" />
              {streak} Streak
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0c1a3f] text-amber-300 text-xs font-bold font-mono tabular-nums">
            <Trophy className="w-3.5 h-3.5" />
            Skor: {score}
          </span>
        </div>
      </div>
      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200/70">
        <div
          className="h-full rounded-full bg-gradient-to-r from-pink-500 via-amber-400 to-emerald-500 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 1. Multiple Choice Quiz Player                                             */
/* ========================================================================== */

interface QuizAnswerRecord {
  question: string;
  selectedOption: string;
  correctOption: string;
  isCorrect: boolean;
  explanation: string;
}

function MultipleChoicePlayer({
  items,
  instructions,
  onRestart,
}: {
  items: QuizQuestionItem[];
  instructions: string;
  onRestart: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [finished, setFinished] = useState(false);
  const [history, setHistory] = useState<QuizAnswerRecord[]>([]);
  const [animKey, setAnimKey] = useState(0);

  const current = items[index];
  const optionLetters = ['A', 'B', 'C', 'D'];

  const handleSelect = (optIdx: number) => {
    if (selected !== null || !current) return;
    setSelected(optIdx);
    setAnimKey((k) => k + 1);
    const isCorrect = optIdx === current.correctIndex;
    if (isCorrect) {
      setScore((s) => s + 1);
      setStreak((st) => {
        const nextSt = st + 1;
        setBestStreak((b) => Math.max(b, nextSt));
        return nextSt;
      });
    } else {
      setStreak(0);
    }
    setHistory((prev) => [
      ...prev,
      {
        question: current.question,
        selectedOption: current.options[optIdx] || '-',
        correctOption: current.options[current.correctIndex] || '-',
        isCorrect,
        explanation: current.explanation,
      },
    ]);
  };

  const handleNext = () => {
    if (index + 1 >= items.length) {
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
      setSelected(null);
    }
  };

  const handlePlayAgain = () => {
    setIndex(0);
    setSelected(null);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setFinished(false);
    setHistory([]);
    onRestart();
  };

  if (items.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Belum ada soal kuis yang tersedia. Silakan generate ulang game.
      </div>
    );
  }

  if (finished) {
    const pct = Math.round((score / items.length) * 100);
    const fb = buildResultFeedback(pct);
    return (
      <div className="space-y-6 animate-game-fade-up">
        <div className="rounded-2xl bg-[#0c1a3f] text-white p-6 sm:p-8 text-center space-y-4">
          <div className="w-20 h-20 mx-auto rounded-2xl bg-white p-1.5 ring-4 ring-amber-300/70 shadow-md overflow-hidden">
            <img
              src={MASCOT_IMAGE_URL}
              alt="DITO Celebration"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain animate-mascot-wave"
            />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-bold mb-2">
              <Trophy className="w-3.5 h-3.5" />
              {fb.badge}
            </div>
            <h3 className="text-2xl font-extrabold tracking-tight">{fb.title}</h3>
            <p className="text-sm text-slate-300 mt-1">{fb.subtitle}</p>
          </div>
          <div className="grid grid-cols-3 gap-3 max-w-md mx-auto pt-2">
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs text-slate-300">Skor Akhir</div>
              <div className="text-2xl font-extrabold text-amber-300 font-mono tabular-nums mt-0.5">
                {score}/{items.length}
              </div>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs text-slate-300">Akurasi</div>
              <div className="text-2xl font-extrabold text-emerald-300 font-mono tabular-nums mt-0.5">
                {pct}%
              </div>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs text-slate-300">Best Streak</div>
              <div className="text-2xl font-extrabold text-orange-300 font-mono tabular-nums mt-0.5">
                {bestStreak}
              </div>
            </div>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={handlePlayAgain}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 text-[#0c1a3f] font-bold text-sm hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <h4 className="text-sm font-bold text-slate-900">Ringkasan Jawaban</h4>
          <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
            {history.map((rec, i) => (
              <div
                key={i}
                className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                  rec.isCorrect
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-rose-50/70 border-rose-200'
                }`}
              >
                <div className="flex items-start gap-2">
                  {rec.isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold text-slate-900">
                      {i + 1}. {rec.question}
                    </div>
                    <div className="text-slate-700">
                      Jawabanmu:{' '}
                      <span className={rec.isCorrect ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>
                        {rec.selectedOption}
                      </span>
                      {!rec.isCorrect && (
                        <>
                          {' · '}Benar:{' '}
                          <span className="font-bold text-emerald-700">{rec.correctOption}</span>
                        </>
                      )}
                    </div>
                    {rec.explanation && (
                      <div className="text-slate-600 italic">{rec.explanation}</div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const isAnswered = selected !== null;
  const isRightAnswer = selected === current.correctIndex;

  return (
    <div className="space-y-5">
      <GameProgressHeader
        currentIndex={index}
        total={items.length}
        score={score}
        streak={streak}
        label="Pertanyaan"
      />

      {instructions && (
        <p className="text-xs text-slate-500 italic bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2">
          {instructions}
        </p>
      )}

      <div
        key={`${current.id}_${index}`}
        className="rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-5 sm:p-6 animate-game-fade-up"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed">
            {current.question}
          </h3>
          <button
            type="button"
            onClick={() => speakEnglish(current.question)}
            title="Dengarkan pengucapan soal"
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#0f1f4b] hover:border-[#0f1f4b]/40 shrink-0 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {current.options.map((option, optIdx) => {
          const isSelectedOpt = selected === optIdx;
          const isCorrectOpt = optIdx === current.correctIndex;
          let btnClass =
            'bg-white border-slate-200 text-slate-800 hover:border-[#0f1f4b] hover:bg-indigo-50/40';
          let badgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
          let animClass = '';

          if (isAnswered) {
            if (isCorrectOpt) {
              btnClass = 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-2 ring-emerald-200';
              badgeClass = 'bg-emerald-600 text-white border-emerald-600';
              if (isSelectedOpt) animClass = 'animate-game-pop';
            } else if (isSelectedOpt) {
              btnClass = 'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-200';
              badgeClass = 'bg-rose-600 text-white border-rose-600';
              animClass = 'animate-game-shake';
            } else {
              btnClass = 'bg-slate-50 border-slate-200 text-slate-400 opacity-75';
              badgeClass = 'bg-slate-100 text-slate-400 border-slate-200';
            }
          }

          return (
            <button
              key={`${optIdx}_${isSelectedOpt ? animKey : 0}`}
              type="button"
              disabled={isAnswered}
              onClick={() => handleSelect(optIdx)}
              className={`group flex items-center gap-3 p-4 rounded-xl border-2 text-left transition-all duration-150 ${btnClass} ${animClass} ${
                isAnswered ? 'cursor-default' : 'cursor-pointer active:scale-[0.98]'
              }`}
            >
              <span
                className={`w-8 h-8 rounded-lg border flex items-center justify-center font-bold text-xs shrink-0 ${badgeClass}`}
              >
                {optionLetters[optIdx] || optIdx + 1}
              </span>
              <span className="text-sm sm:text-[15px] font-semibold leading-snug flex-1">
                {option}
              </span>
              {isAnswered && isCorrectOpt && (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              {isAnswered && isSelectedOpt && !isCorrectOpt && (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {isAnswered && (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-game-fade-up ${
            isRightAnswer
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="space-y-1 min-w-0">
            <div className="font-bold text-sm flex items-center gap-1.5">
              {isRightAnswer ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Benar! Awesome!
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-rose-600" />
                  Kurang tepat! Jawaban benar: {optionLetters[current.correctIndex]}.{' '}
                  {current.options[current.correctIndex]}
                </>
              )}
            </div>
            {current.explanation && (
              <p className="text-xs leading-relaxed opacity-90">{current.explanation}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0c1a3f] text-white text-xs font-bold hover:bg-[#19306e] transition-colors shrink-0 cursor-pointer whitespace-nowrap"
          >
            {index + 1 >= items.length ? 'Lihat Skor Akhir' : 'Next Question'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/* 2. Word Scramble Player                                                    */
/* ========================================================================== */

interface ScrambleHistoryRecord {
  word: string;
  userAnswer: string;
  isCorrect: boolean;
  skipped: boolean;
  hintId: string;
}

interface ScrambleTile {
  id: number;
  letter: string;
}

function buildTilesFromWord(word: string, scrambled: string): ScrambleTile[] {
  const source = scrambled && scrambled.length === word.length ? scrambled : word;
  return source.split('').map((ch, idx) => ({ id: idx, letter: ch }));
}

function WordScramblePlayer({
  items,
  instructions,
  onRestart,
}: {
  items: ScrambleWordItem[];
  instructions: string;
  onRestart: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [poolTiles, setPoolTiles] = useState<ScrambleTile[]>([]);
  const [pickedIds, setPickedIds] = useState<number[]>([]);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [status, setStatus] = useState<'playing' | 'correct' | 'wrong' | 'skipped'>('playing');
  const [wrongPulse, setWrongPulse] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);
  const [history, setHistory] = useState<ScrambleHistoryRecord[]>([]);

  const current = items[index];

  useEffect(() => {
    if (!current) return;
    setPoolTiles(buildTilesFromWord(current.word, current.scrambled));
    setPickedIds([]);
    setTypedAnswer('');
    setShowHint(false);
    setStatus('playing');
  }, [current, index]);

  const assembledWord = pickedIds
    .map((id) => poolTiles.find((t) => t.id === id)?.letter || '')
    .join('');

  const effectiveAnswer = (typedAnswer.trim() || assembledWord).toUpperCase().replace(/[^A-Z]/g, '');

  const handleTilePick = (tileId: number) => {
    if (status !== 'playing' && status !== 'wrong') return;
    if (pickedIds.includes(tileId)) return;
    setTypedAnswer('');
    setStatus('playing');
    setPickedIds((prev) => [...prev, tileId]);
  };

  const handleSlotUndo = (slotIndex: number) => {
    if (status !== 'playing' && status !== 'wrong') return;
    setTypedAnswer('');
    setStatus('playing');
    setPickedIds((prev) => prev.filter((_, idx) => idx !== slotIndex));
  };

  const handleShuffle = () => {
    if (status === 'correct' || status === 'skipped') return;
    setPickedIds([]);
    setTypedAnswer('');
    setPoolTiles((prev) => shuffleArray(prev));
    setStatus('playing');
  };

  const handleClear = () => {
    if (status === 'correct' || status === 'skipped') return;
    setPickedIds([]);
    setTypedAnswer('');
    setStatus('playing');
  };

  const handleCheck = () => {
    if (!current || status === 'correct' || status === 'skipped') return;
    if (!effectiveAnswer) return;
    if (effectiveAnswer === current.word.toUpperCase()) {
      setStatus('correct');
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
      setHistory((prev) => [
        ...prev,
        {
          word: current.word,
          userAnswer: effectiveAnswer,
          isCorrect: true,
          skipped: false,
          hintId: current.hintId,
        },
      ]);
    } else {
      setStatus('wrong');
      setWrongPulse((p) => p + 1);
      setStreak(0);
    }
  };

  const handleSkip = () => {
    if (!current || status === 'correct' || status === 'skipped') return;
    setStatus('skipped');
    setStreak(0);
    setHistory((prev) => [
      ...prev,
      {
        word: current.word,
        userAnswer: effectiveAnswer || '(Dilewati)',
        isCorrect: false,
        skipped: true,
        hintId: current.hintId,
      },
    ]);
  };

  const handleNext = () => {
    if (index + 1 >= items.length) {
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
    }
  };

  const handlePlayAgain = () => {
    setIndex(0);
    setScore(0);
    setStreak(0);
    setFinished(false);
    setHistory([]);
    onRestart();
  };

  if (items.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Belum ada kata scramble yang tersedia. Silakan generate ulang game.
      </div>
    );
  }

  if (finished) {
    const pct = Math.round((score / items.length) * 100);
    const fb = buildResultFeedback(pct);
    return (
      <div className="space-y-6 animate-game-fade-up">
        <div className="rounded-2xl bg-[#0c1a3f] text-white p-6 sm:p-8 text-center space-y-4">
          <div className="w-20 h-20 mx-auto rounded-2xl bg-white p-1.5 ring-4 ring-amber-300/70 shadow-md overflow-hidden">
            <img
              src={MASCOT_IMAGE_URL}
              alt="DITO Celebration"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain animate-mascot-wave"
            />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-bold mb-2">
              <Trophy className="w-3.5 h-3.5" />
              {fb.badge}
            </div>
            <h3 className="text-2xl font-extrabold tracking-tight">{fb.title}</h3>
            <p className="text-sm text-slate-300 mt-1">{fb.subtitle}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 max-w-xs mx-auto pt-2">
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs text-slate-300">Kata Benar</div>
              <div className="text-2xl font-extrabold text-amber-300 font-mono tabular-nums mt-0.5">
                {score}/{items.length}
              </div>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs text-slate-300">Akurasi</div>
              <div className="text-2xl font-extrabold text-emerald-300 font-mono tabular-nums mt-0.5">
                {pct}%
              </div>
            </div>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={handlePlayAgain}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 text-[#0c1a3f] font-bold text-sm hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {history.map((rec, i) => (
            <div
              key={i}
              className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                rec.isCorrect
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-amber-50/70 border-amber-200'
              }`}
            >
              <div className="min-w-0">
                <div className="font-mono font-bold text-slate-900 tracking-wider">{rec.word}</div>
                <div className="text-slate-600 truncate">{rec.hintId}</div>
              </div>
              {rec.isCorrect ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  Benar
                </span>
              ) : (
                <span className="text-amber-800 font-semibold shrink-0">Dilewati</span>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  const isResolved = status === 'correct' || status === 'skipped';
  const filledSentence = current.exampleSentence.includes('_____')
    ? current.exampleSentence.replace(/_{3,}/g, current.word.toLowerCase())
    : current.exampleSentence;

  return (
    <div className="space-y-5">
      <GameProgressHeader
        currentIndex={index}
        total={items.length}
        score={score}
        streak={streak}
        label="Kata"
      />

      {instructions && (
        <p className="text-xs text-slate-500 italic bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2">
          {instructions}
        </p>
      )}

      {/* Clue card */}
      <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/60 p-5 space-y-2 animate-game-fade-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Clue ({current.word.length} huruf)
            </div>
            <p className="text-base font-bold text-slate-900 mt-1">{current.clue}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowHint((h) => !h)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-amber-800 text-xs font-semibold hover:bg-amber-100 cursor-pointer shrink-0"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            {showHint ? 'Tutup Hint' : 'Hint'}
          </button>
        </div>
        {showHint && (
          <div className="text-xs text-amber-900 bg-white/80 border border-amber-200 rounded-lg px-3 py-2">
            Huruf pertama: <span className="font-mono font-bold">{current.word[0]}</span> · Arti:{' '}
            <span className="font-semibold">{current.hintId}</span>
          </div>
        )}
      </div>

      {/* Answer slots */}
      <div
        key={status === 'wrong' ? `wrong_${wrongPulse}` : status}
        className={`rounded-2xl border-2 p-5 text-center space-y-3 transition-colors ${
          status === 'correct'
            ? 'border-emerald-400 bg-emerald-50/70 animate-game-pop'
            : status === 'wrong'
              ? 'border-rose-400 bg-rose-50/70 animate-game-shake'
              : status === 'skipped'
                ? 'border-amber-300 bg-amber-50/50'
                : 'border-dashed border-slate-300 bg-white'
        }`}
      >
        <div className="flex flex-wrap justify-center gap-2">
          {current.word.split('').map((targetLetter, slotIdx) => {
            const letter = isResolved
              ? targetLetter
              : typedAnswer
                ? typedAnswer.toUpperCase().replace(/[^A-Z]/g, '')[slotIdx] || ''
                : poolTiles.find((t) => t.id === pickedIds[slotIdx])?.letter || '';
            const clickable = !isResolved && !typedAnswer && slotIdx < pickedIds.length;
            return (
              <button
                key={slotIdx}
                type="button"
                disabled={!clickable}
                onClick={() => handleSlotUndo(slotIdx)}
                className={`w-10 h-11 sm:w-12 sm:h-12 rounded-xl border-2 font-mono text-lg sm:text-xl font-extrabold flex items-center justify-center transition-all ${
                  isResolved
                    ? status === 'correct'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-amber-500 text-white border-amber-500'
                    : letter
                      ? 'bg-[#0c1a3f] text-amber-300 border-[#0c1a3f] hover:bg-[#19306e] cursor-pointer'
                      : 'bg-slate-50 border-slate-300 text-slate-300'
                }`}
              >
                {letter || '·'}
              </button>
            );
          })}
        </div>

        {/* Scrambled tile bank */}
        {!isResolved && (
          <div className="pt-2 space-y-3">
            <div className="text-[11px] font-medium text-slate-500">
              Ketuk huruf acak di bawah atau ketik langsung jawabanmu:
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {poolTiles.map((tile) => {
                const used = pickedIds.includes(tile.id);
                return (
                  <button
                    key={tile.id}
                    type="button"
                    disabled={used}
                    onClick={() => handleTilePick(tile.id)}
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border-2 font-mono text-base sm:text-lg font-extrabold transition-all ${
                      used
                        ? 'bg-slate-100 border-slate-200 text-slate-300 cursor-default scale-95'
                        : 'bg-white border-slate-300 text-slate-900 hover:border-amber-500 hover:bg-amber-50 hover:-translate-y-0.5 shadow-xs cursor-pointer'
                    }`}
                  >
                    {tile.letter}
                  </button>
                );
              })}
            </div>
            <div className="max-w-xs mx-auto">
              <input
                type="text"
                value={typedAnswer}
                onChange={(e) => {
                  setTypedAnswer(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, current.word.length));
                  setPickedIds([]);
                  setStatus('playing');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCheck();
                }}
                placeholder="Atau ketik kata di sini..."
                className="w-full px-3 py-2 text-center text-sm font-mono font-bold tracking-widest uppercase border border-slate-300 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20"
              />
            </div>
          </div>
        )}
      </div>

      {/* Status feedback or action buttons */}
      {status === 'wrong' && (
        <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          Belum tepat! Cek kembali susunan huruf atau gunakan tombol Hint.
        </div>
      )}

      {isResolved ? (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-game-fade-up ${
            status === 'correct'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="space-y-1">
            <div className="font-bold text-sm flex items-center gap-2">
              {status === 'correct' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Tepat sekali! Kata: <span className="font-mono">{current.word}</span> ({current.hintId})
                </>
              ) : (
                <>
                  Jawaban: <span className="font-mono">{current.word}</span> ({current.hintId})
                </>
              )}
              <button
                type="button"
                onClick={() => speakEnglish(current.word)}
                title="Dengarkan pengucapan"
                className="p-1 rounded bg-white/80 border border-slate-200 hover:bg-white cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs italic opacity-90">{filledSentence}</p>
          </div>
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0c1a3f] text-white text-xs font-bold hover:bg-[#19306e] shrink-0 cursor-pointer whitespace-nowrap"
          >
            {index + 1 >= items.length ? 'Lihat Skor Akhir' : 'Next Word'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShuffle}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Acak
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              Hapus
            </button>
            <button
              type="button"
              onClick={handleSkip}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Lewati
            </button>
          </div>
          <button
            type="button"
            disabled={effectiveAnswer.length === 0}
            onClick={handleCheck}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0c1a3f] text-amber-300 text-xs font-bold hover:bg-[#19306e] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            Check Answer
          </button>
        </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/* 3. Flashcards Player                                                       */
/* ========================================================================== */

function FlashcardPlayer({
  items,
  instructions,
  onRestart,
}: {
  items: FlashcardItem[];
  instructions: string;
  onRestart: () => void;
}) {
  const [deck, setDeck] = useState<FlashcardItem[]>(items);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Record<string, boolean>>({});
  const [practiceIds, setPracticeIds] = useState<Record<string, boolean>>({});
  const [completed, setCompleted] = useState(false);
  const [feedbackAnim, setFeedbackAnim] = useState<'mastered' | 'practice' | null>(null);

  useEffect(() => {
    setDeck(items);
    setIndex(0);
    setFlipped(false);
    setMasteredIds({});
    setPracticeIds({});
    setCompleted(false);
  }, [items]);

  const current = deck[index];
  const masteredCount = useMemo(
    () => Object.keys(masteredIds).filter((k) => masteredIds[k]).length,
    [masteredIds],
  );
  const practiceCount = useMemo(
    () => Object.keys(practiceIds).filter((k) => practiceIds[k] && !masteredIds[k]).length,
    [practiceIds, masteredIds],
  );

  const handleMark = (kind: 'mastered' | 'practice') => {
    if (!current) return;
    setFeedbackAnim(kind);
    if (kind === 'mastered') {
      setMasteredIds((prev) => ({ ...prev, [current.id]: true }));
      setPracticeIds((prev) => {
        const next = { ...prev };
        delete next[current.id];
        return next;
      });
    } else {
      setPracticeIds((prev) => ({ ...prev, [current.id]: true }));
      setMasteredIds((prev) => {
        const next = { ...prev };
        delete next[current.id];
        return next;
      });
    }

    window.setTimeout(() => {
      setFeedbackAnim(null);
      if (index + 1 >= deck.length) {
        setCompleted(true);
      } else {
        setFlipped(false);
        setIndex((i) => i + 1);
      }
    }, 240);
  };

  const handleShuffleDeck = () => {
    setDeck((prev) => shuffleArray(prev));
    setIndex(0);
    setFlipped(false);
  };

  const handleReviewMissed = () => {
    const missed = items.filter((card) => !masteredIds[card.id]);
    if (missed.length === 0) return;
    setDeck(missed);
    setIndex(0);
    setFlipped(false);
    setCompleted(false);
  };

  const handlePlayAgain = () => {
    setDeck(items);
    setIndex(0);
    setFlipped(false);
    setMasteredIds({});
    setPracticeIds({});
    setCompleted(false);
    onRestart();
  };

  if (items.length === 0 || !current) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Belum ada kartu flashcard yang tersedia. Silakan generate ulang game.
      </div>
    );
  }

  if (completed) {
    const totalOrig = items.length;
    const pct = Math.round((masteredCount / Math.max(1, totalOrig)) * 100);
    const fb = buildResultFeedback(pct);
    const hasMissed = masteredCount < totalOrig;
    return (
      <div className="space-y-6 animate-game-fade-up">
        <div className="rounded-2xl bg-[#0c1a3f] text-white p-6 sm:p-8 text-center space-y-4">
          <div className="w-20 h-20 mx-auto rounded-2xl bg-white p-1.5 ring-4 ring-amber-300/70 shadow-md overflow-hidden">
            <img
              src={MASCOT_IMAGE_URL}
              alt="DITO Celebration"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain animate-mascot-wave"
            />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-bold mb-2">
              <Trophy className="w-3.5 h-3.5" />
              {fb.badge}
            </div>
            <h3 className="text-2xl font-extrabold tracking-tight">{fb.title}</h3>
            <p className="text-sm text-slate-300 mt-1">{fb.subtitle}</p>
          </div>
          <div className="grid grid-cols-3 gap-3 max-w-md mx-auto pt-2">
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs text-slate-300">Sudah Hafal</div>
              <div className="text-2xl font-extrabold text-emerald-300 font-mono tabular-nums mt-0.5">
                {masteredCount}
              </div>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs text-slate-300">Perlu Latihan</div>
              <div className="text-2xl font-extrabold text-amber-300 font-mono tabular-nums mt-0.5">
                {practiceCount}
              </div>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/15 p-3">
              <div className="text-xs text-slate-300">Penguasaan</div>
              <div className="text-2xl font-extrabold text-sky-300 font-mono tabular-nums mt-0.5">
                {pct}%
              </div>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            {hasMissed && (
              <button
                type="button"
                onClick={handleReviewMissed}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-white font-semibold text-sm hover:bg-white/25 transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                Ulangi Kartu Belum Hafal ({totalOrig - masteredCount})
              </button>
            )}
            <button
              type="button"
              onClick={handlePlayAgain}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-400 text-[#0c1a3f] font-bold text-sm hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Play Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <GameProgressHeader
        currentIndex={index}
        total={deck.length}
        score={masteredCount}
        label="Kartu"
      />

      {instructions && (
        <p className="text-xs text-slate-500 italic bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2">
          {instructions}
        </p>
      )}

      {/* 3D Flip Card */}
      <div
        className={`perspective-1000 w-full max-w-xl mx-auto ${
          feedbackAnim === 'mastered'
            ? 'animate-game-pop'
            : feedbackAnim === 'practice'
              ? 'animate-game-shake'
              : ''
        }`}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => setFlipped((f) => !f)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setFlipped((f) => !f);
            }
          }}
          className={`relative w-full min-h-[260px] sm:min-h-[290px] transition-transform duration-500 preserve-3d cursor-pointer ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Front Face */}
          <div className="absolute inset-0 backface-hidden rounded-2xl border-2 border-[#0c1a3f]/15 bg-gradient-to-br from-[#0c1a3f] via-[#13285e] to-[#1e3a8a] text-white p-6 sm:p-8 flex flex-col items-center justify-between shadow-lg">
            <div className="w-full flex items-center justify-between gap-2">
              <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold text-amber-200">
                {current.category || 'Vocabulary'}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakEnglish(current.front);
                }}
                title="Dengarkan pelafalan"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Audio
              </button>
            </div>
            <div className="text-center space-y-2 py-4">
              <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                {current.front}
              </div>
              {current.pronunciation && (
                <div className="text-sm font-mono text-amber-200/90">
                  {current.pronunciation}
                </div>
              )}
            </div>
            <div className="text-xs text-slate-300">
              Ketuk kartu untuk melihat arti &amp; contoh kalimat
            </div>
          </div>

          {/* Back Face */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-2xl border-2 border-violet-300 bg-white text-slate-900 p-6 sm:p-8 flex flex-col justify-between shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-1 rounded-full bg-violet-100 text-violet-800 text-[11px] font-bold">
                Arti &amp; Penjelasan
              </span>
              <span className="text-xs font-mono text-slate-400">{current.front}</span>
            </div>
            <div className="space-y-3 py-2 text-center">
              <div className="text-xl sm:text-2xl font-extrabold text-[#0c1a3f]">
                {current.back}
              </div>
              {current.example && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-left">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Example Sentence
                  </div>
                  <p className="text-xs sm:text-sm text-slate-800 italic leading-relaxed">
                    “{current.example}”
                  </p>
                </div>
              )}
              {current.tip && (
                <div className="text-xs text-violet-800 bg-violet-50 border border-violet-200/70 rounded-lg px-3 py-2 text-left">
                  <span className="font-bold">Tip:</span> {current.tip}
                </div>
              )}
            </div>
            <div className="text-center text-[11px] text-slate-400">
              Ketuk lagi untuk kembali ke depan
            </div>
          </div>
        </div>
      </div>

      {/* Mastery controls */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => handleMark('practice')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-amber-300 bg-amber-50 text-amber-900 text-xs sm:text-sm font-bold hover:bg-amber-100 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          Need Practice
        </button>
        <button
          type="button"
          onClick={() => handleMark('mastered')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 transition-colors shadow-xs cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          I Got It!
        </button>
      </div>

      {/* Navigation bar */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-200">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => {
            setFlipped(false);
            setIndex((i) => Math.max(0, i - 1));
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Prev
        </button>
        <button
          type="button"
          onClick={handleShuffleDeck}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Shuffle className="w-3.5 h-3.5" />
          Shuffle Deck
        </button>
        <button
          type="button"
          disabled={index + 1 >= deck.length}
          onClick={() => {
            setFlipped(false);
            setIndex((i) => Math.min(deck.length - 1, i + 1));
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* Main View: Interactive Game Builder                                        */
/* ========================================================================== */

export function InteractiveGameBuilderView({
  activeTeacher,
  documents,
  initialDoc,
  onSaveDocument,
  onDeleteDocument,
}: InteractiveGameBuilderViewProps) {
  const [activeTab, setActiveTab] = useState<'my_games' | 'game_master' | 'builder'>('my_games');
  const [myGamesFilter, setMyGamesFilter] = useState<'all' | 'custom' | 'static'>('all');
  const [myGamesQuery, setMyGamesFilterQuery] = useState('');

  // Custom game creation/edit modal & active runtime state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomGame, setEditingCustomGame] = useState<{
    docId: string;
    data: CustomGameData;
  } | null>(null);
  const [activeCustomGame, setActiveCustomGame] = useState<CustomGameData | null>(null);
  const [customLaunchKey, setCustomLaunchKey] = useState(0);

  const [topic, setTopic] = useState('Simple Past Tense');
  const [grade, setGrade] = useState('8');
  const [gameType, setGameType] = useState<GameType>('multiple_choice');
  const [questionCount, setQuestionCount] = useState<number>(5);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [gameData, setGameData] = useState<GameData | null>(null);
  const [currentDocId, setCurrentDocId] = useState<string>('');
  const [playSession, setPlaySession] = useState(0);
  const [savedNotice, setSavedNotice] = useState(false);
  const [classroomMode, setClassroomMode] = useState(false);

  const previewRef = useRef<HTMLDivElement>(null);

  // Saved games belonging to the currently logged-in teacher account
  const myGameDocs = useMemo(() => {
    return [...documents]
      .filter((doc) => {
        if (doc.category !== 'game') return false;
        if (isCustomGameData(doc.data)) {
          return doc.data.ownerId === activeTeacher.id;
        }
        return true;
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [documents, activeTeacher.id]);

  const filteredMyGames = useMemo(() => {
    return myGameDocs.filter((doc) => {
      const isCustom = isCustomGameData(doc.data);
      if (myGamesFilter === 'custom' && !isCustom) return false;
      if (myGamesFilter === 'static' && isCustom) return false;
      if (!myGamesQuery.trim()) return true;
      const q = myGamesQuery.toLowerCase();
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.subtitle.toLowerCase().includes(q) ||
        `kelas ${doc.kelas}`.includes(q)
      );
    });
  }, [myGameDocs, myGamesFilter, myGamesQuery]);

  // Hydrate when opened from Archive
  useEffect(() => {
    if (initialDoc && initialDoc.category === 'game') {
      if (isCustomGameData(initialDoc.data)) {
        if (initialDoc.data.ownerId === activeTeacher.id) {
          setActiveCustomGame(initialDoc.data);
          setCustomLaunchKey((k) => k + 1);
          setActiveTab('game_master');
        }
      } else {
        const data = initialDoc.data as GameData;
        setActiveTab('builder');
        setGameData(data);
        setCurrentDocId(initialDoc.id);
        setTopic(data.topic || 'Simple Past Tense');
        setGrade(String(data.grade || initialDoc.kelas || '8'));
        setGameType(data.gameType || 'multiple_choice');
        setQuestionCount(Number(data.questionCount) || 5);
        setPlaySession((s) => s + 1);
        setError('');
      }
    }
  }, [initialDoc, activeTeacher.id]);

  const handleOpenCreateModal = () => {
    setEditingCustomGame(null);
    setModalOpen(true);
  };

  const handleSaveCustomGame = (
    data: CustomGameData,
    options: { docId?: string; playNow: boolean },
  ) => {
    const now = new Date().toISOString();
    const docId = options.docId || `custom_game_${Date.now()}`;
    const typeMeta = getCustomGameTypeMeta(data.gameType);
    const savedDoc: SavedDocument = {
      id: docId,
      category: 'game',
      title: data.title,
      subtitle: `${typeMeta.label} · ${data.subjectGrade}`,
      kelas: data.grade,
      createdAt: now,
      updatedAt: now,
      data,
    };
    onSaveDocument(savedDoc);
    setModalOpen(false);
    setEditingCustomGame(null);

    if (options.playNow) {
      setActiveCustomGame(data);
      setCustomLaunchKey((k) => k + 1);
      setActiveTab('game_master');
    } else {
      setActiveTab('my_games');
    }
  };

  const handlePlayGameDoc = (doc: SavedDocument) => {
    if (isCustomGameData(doc.data)) {
      setActiveCustomGame(doc.data);
      setCustomLaunchKey((k) => k + 1);
      setActiveTab('game_master');
    } else {
      const data = doc.data as GameData;
      setGameData(data);
      setCurrentDocId(doc.id);
      setTopic(data.topic || 'Simple Past Tense');
      setGrade(String(data.grade || doc.kelas || '8'));
      setGameType(data.gameType || 'multiple_choice');
      setQuestionCount(Number(data.questionCount) || 5);
      setPlaySession((s) => s + 1);
      setError('');
      setActiveTab('builder');
    }
  };

  // Close classroom mode with Escape
  useEffect(() => {
    if (!classroomMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClassroomMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [classroomMode]);

  const buildSavedDoc = (data: GameData, docId: string): SavedDocument => {
    const meta = getGameTypeMeta(data.gameType);
    const now = new Date().toISOString();
    return {
      id: docId,
      category: 'game',
      title: data.title,
      subtitle: `${meta.shortLabel} · ${data.questionCount} soal · ${data.topic}`,
      kelas: data.grade,
      createdAt: now,
      updatedAt: now,
      data,
    };
  };

  const handleSaveManual = () => {
    if (!gameData) return;
    const id = currentDocId || `game_${Date.now()}`;
    setCurrentDocId(id);
    onSaveDocument(buildSavedDoc(gameData, id));
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  };

  useForceSaveListener(() => {
    if (!gameData) return;
    const id = currentDocId || `game_${Date.now()}`;
    setCurrentDocId(id);
    onSaveDocument(buildSavedDoc(gameData, id));
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  });

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      setError('Mohon isi Topik / Materi terlebih dahulu.');
      return;
    }

    setGenerating(true);
    setError('');
    setSavedNotice(false);

    try {
      const res = await fetch('/api/generate/game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cleanTopic,
          grade,
          gameType,
          questionCount,
        }),
      });

      const json = await parseApiJsonResponse<{ data?: GameData; error?: string }>(
        res,
        'Gagal membuat game dari AI. Silakan coba lagi.',
      );
      if (!json.data) {
        throw new Error(json.error || 'Gagal membuat game dari AI. Silakan coba lagi.');
      }

      const generated = json.data;
      const newDocId = `game_${Date.now()}`;
      setGameData(generated);
      setCurrentDocId(newDocId);
      setPlaySession((s) => s + 1);
      onSaveDocument(buildSavedDoc(generated, newDocId));
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2600);

      window.setTimeout(() => {
        previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Terjadi gangguan saat menghubungi layanan AI. Silakan coba kembali.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const activeMeta = gameData ? getGameTypeMeta(gameData.gameType) : getGameTypeMeta(gameType);

  const playerContent = gameData ? (
    <div className="space-y-5">
      {/* Player header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${activeMeta.badgeClass}`}
            >
              {activeMeta.label}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
              Grade {gameData.grade}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 font-mono tabular-nums">
              {gameData.questionCount} soal
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
            {gameData.title}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPlaySession((s) => s + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Play Again
          </button>
          <button
            type="button"
            onClick={handleSaveManual}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {savedNotice ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Tersimpan
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                Simpan ke Arsip
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setClassroomMode((m) => !m)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0c1a3f] text-amber-300 text-xs font-bold hover:bg-[#19306e] cursor-pointer"
          >
            {classroomMode ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                Tutup Layar Penuh
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                Mode Kelas
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      {gameData.gameType === 'multiple_choice' && (
        <MultipleChoicePlayer
          key={`mc_${currentDocId}_${playSession}`}
          items={gameData.quizItems || []}
          instructions={gameData.instructions}
          onRestart={() => setPlaySession((s) => s + 1)}
        />
      )}

      {gameData.gameType === 'word_scramble' && (
        <WordScramblePlayer
          key={`ws_${currentDocId}_${playSession}`}
          items={gameData.scrambleItems || []}
          instructions={gameData.instructions}
          onRestart={() => setPlaySession((s) => s + 1)}
        />
      )}

      {gameData.gameType === 'flashcards' && (
        <FlashcardPlayer
          key={`fc_${currentDocId}_${playSession}`}
          items={gameData.flashcardItems || []}
          instructions={gameData.instructions}
          onRestart={() => setPlaySession((s) => s + 1)}
        />
      )}
    </div>
  ) : null;

  return (
    <div className="space-y-6">
      {/* Page Hero Banner */}
      <section className="rounded-2xl bg-[#0c1a3f] text-white p-6 sm:p-7 border border-[#1a2f66]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-pink-400 to-rose-600 flex items-center justify-center shadow-md shrink-0">
              <Gamepad2 className="w-7 h-7 text-white" />
            </div>
            <div>
              <div className="text-xs font-semibold text-amber-300 tracking-wide">
                Pembuat Media &amp; Game Interaktif Bahasa Inggris
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
                Interactive Game Builder
              </h1>
              <p className="text-sm text-slate-300 mt-1 max-w-2xl">
                Satu menu terpadu untuk <strong>Game Saya</strong>, <strong>English Game Master</strong>, serta pembuat <strong>Quiz, Word Scramble &amp; Flashcard</strong> siap tayang di kelas.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 text-[#0c1a3f] font-extrabold text-sm hover:bg-amber-300 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.75]" />
              Buat Game Baru
            </button>
            <div className="hidden md:flex w-16 h-16 rounded-2xl bg-white p-1 border-2 border-amber-300/80 shrink-0 overflow-hidden">
              <img
                src={MASCOT_IMAGE_URL}
                alt="DITO"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain animate-mascot-float"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Unified Mode Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('my_games')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all cursor-pointer ${
              activeTab === 'my_games'
                ? 'bg-white text-[#0c1a3f] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderHeart className="w-4 h-4 text-rose-600" />
            Game Saya
            <span className="px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700 text-[11px] font-mono tabular-nums">
              {myGameDocs.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveCustomGame(null);
              setActiveTab('game_master');
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all cursor-pointer ${
              activeTab === 'game_master'
                ? 'bg-white text-[#0c1a3f] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquareText className="w-4 h-4 text-pink-600" />
            English Game Master
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('builder')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all cursor-pointer ${
              activeTab === 'builder'
                ? 'bg-white text-[#0c1a3f] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Gamepad2 className="w-4 h-4 text-violet-600" />
            Quiz, Scramble &amp; Flashcard
          </button>
        </div>
      </div>

      {activeTab === 'my_games' ? (
        <section className="space-y-5">
          {/* Toolbar Filter & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: `Semua (${myGameDocs.length})` },
                {
                  id: 'custom',
                  label: `Game Kustom (${myGameDocs.filter((d) => isCustomGameData(d.data)).length})`,
                },
                {
                  id: 'static',
                  label: `Quiz / Scramble / Flashcard (${myGameDocs.filter((d) => !isCustomGameData(d.data)).length})`,
                },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setMyGamesFilter(f.id as 'all' | 'custom' | 'static')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    myGamesFilter === f.id
                      ? 'bg-[#0c1a3f] border-[#0c1a3f] text-amber-300'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={myGamesQuery}
                onChange={(e) => setMyGamesFilterQuery(e.target.value)}
                placeholder="Cari game saya..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/20"
              />
            </div>
          </div>

          {filteredMyGames.length === 0 ? (
            <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 sm:p-12 flex flex-col items-center text-center gap-4">
              <div className="w-24 h-24 rounded-2xl bg-pink-50 border border-pink-200 p-2 flex items-center justify-center">
                <img
                  src={MASCOT_IMAGE_URL}
                  alt="DITO Game Saya"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain animate-mascot-float"
                />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="text-base font-extrabold text-slate-900">
                  {myGameDocs.length === 0
                    ? `Belum Ada Game di Akun ${activeTeacher.nickname || activeTeacher.fullName}`
                    : 'Tidak ada game yang cocok dengan filter'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Buat game interaktif versi Anda sendiri lengkap dengan materi &amp; aturan main, atau mainkan 5 mini-game bawaan di tab <strong>English Game Master</strong>.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs sm:text-sm font-bold hover:from-pink-600 hover:to-rose-700 shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Buat Game Baru
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCustomGame(null);
                    setActiveTab('game_master');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs sm:text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  <MessageSquareText className="w-4 h-4 text-pink-600" />
                  Coba English Game Master
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredMyGames.map((doc) => {
                const isCustom = isCustomGameData(doc.data);
                const badgeInfo = isCustom
                  ? getCustomGameTypeMeta((doc.data as CustomGameData).gameType)
                  : getGameTypeMeta((doc.data as GameData).gameType);
                const snippet = isCustom
                  ? (doc.data as CustomGameData).instructions
                  : (doc.data as GameData).instructions || doc.subtitle;

                return (
                  <article
                    key={doc.id}
                    className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-pink-300 hover:shadow-md transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${badgeInfo.badgeClass}`}
                        >
                          {isCustom ? `AI · ${badgeInfo.label}` : badgeInfo.label}
                        </span>
                        <span className="text-[10.5px] font-semibold text-slate-500 font-mono tabular-nums">
                          Kelas {doc.kelas}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug line-clamp-2">
                          {doc.title}
                        </h3>
                        <p className="text-[11px] font-medium text-slate-500 mt-0.5 truncate">
                          {isCustom ? (doc.data as CustomGameData).subjectGrade : doc.subtitle}
                        </p>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3 bg-slate-50 border border-slate-100 rounded-xl p-2.5">
                        {snippet}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handlePlayGameDoc(doc)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-xs font-bold hover:from-pink-600 hover:to-rose-700 shadow-xs cursor-pointer flex-1"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Mainkan
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCustomGame({
                              docId: doc.id,
                              data: doc.data as CustomGameData,
                            });
                            setModalOpen(true);
                          }}
                          title="Edit game"
                          className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#0c1a3f] hover:bg-slate-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (activeCustomGame && isCustom && activeCustomGame.title === doc.title) {
                            setActiveCustomGame(null);
                          }
                          onDeleteDocument(doc.id);
                        }}
                        title="Hapus game"
                        className="p-2 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : activeTab === 'game_master' ? (
        <GameMasterChat
          customGame={activeCustomGame}
          autoStartKey={customLaunchKey}
          onExitCustomGame={() => {
            setActiveCustomGame(null);
            setActiveTab('my_games');
          }}
        />
      ) : (
        <>
          {/* Main Split Grid: Form + Interactive Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Card */}
        <form
          onSubmit={handleGenerate}
          className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-lg bg-pink-100 text-pink-700 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Pengaturan Game</h2>
              <p className="text-[11px] text-slate-500">Isi topik lalu klik Generate Game</p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Topic Input */}
            <div className="space-y-1.5">
              <label
                htmlFor="game-topic"
                className="block text-xs font-semibold text-slate-700"
              >
                Topik / Materi
              </label>
              <input
                id="game-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Contoh: Simple Past Tense, Descriptive Text..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {TOPIC_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTopic(preset)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
                      topic === preset
                        ? 'bg-pink-50 border-pink-300 text-pink-800'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Grade Select */}
            <div className="space-y-1.5">
              <label
                htmlFor="game-grade"
                className="block text-xs font-semibold text-slate-700"
              >
                Jenjang / Kelas
              </label>
              <select
                id="game-grade"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
              >
                <option value="7">Grade 7 (Kelas VII SMP)</option>
                <option value="8">Grade 8 (Kelas VIII SMP)</option>
                <option value="9">Grade 9 (Kelas IX SMP)</option>
              </select>
            </div>

            {/* Game Type Dropdown */}
            <div className="space-y-1.5">
              <label
                htmlFor="game-type"
                className="block text-xs font-semibold text-slate-700"
              >
                Jenis Game
              </label>
              <select
                id="game-type"
                value={gameType}
                onChange={(e) => setGameType(e.target.value as GameType)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
              >
                {GAME_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {getGameTypeMeta(gameType).desc}
              </p>
            </div>

            {/* Question Count */}
            <div className="space-y-1.5">
              <label
                htmlFor="game-count"
                className="block text-xs font-semibold text-slate-700"
              >
                Jumlah Soal
              </label>
              <select
                id="game-count"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
              >
                {QUESTION_COUNT_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n} soal
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white font-bold text-sm hover:from-pink-600 hover:to-rose-700 disabled:opacity-60 disabled:cursor-not-allowed shadow-sm transition-all cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Membuat Game...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Game
              </>
            )}
          </button>

          <p className="text-[11px] text-slate-500 text-center">
            Game yang berhasil dibuat otomatis tersimpan di Arsip akun Anda.
          </p>
        </form>

        {/* Interactive Preview Area */}
        <section
          ref={previewRef}
          className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 shadow-xs min-h-[440px] flex flex-col justify-center"
        >
          {generating ? (
            <div className="py-16 flex flex-col items-center justify-center text-center gap-4">
              <div className="w-24 h-24 rounded-2xl bg-pink-50 border border-pink-200 p-2 flex items-center justify-center">
                <img
                  src={MASCOT_IMAGE_URL}
                  alt="DITO sedang membuat game"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain animate-mascot-wave"
                />
              </div>
              <div className="space-y-1">
                <div className="text-base font-bold text-slate-900">
                  DITO sedang merancang game interaktif...
                </div>
                <p className="text-xs text-slate-500">
                  Menyiapkan {questionCount} soal {getGameTypeMeta(gameType).label} untuk Grade {grade} tentang “{topic}”.
                </p>
              </div>
              <Loader2 className="w-6 h-6 text-pink-600 animate-spin" />
            </div>
          ) : gameData ? (
            playerContent
          ) : (
            <div className="py-10 flex flex-col items-center justify-center text-center gap-5 max-w-lg mx-auto">
              <div className="w-28 h-28 rounded-3xl bg-amber-50 border-2 border-amber-200/80 p-2 flex items-center justify-center shadow-xs">
                <img
                  src={MASCOT_IMAGE_URL}
                  alt="DITO Interactive Game Builder"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain animate-mascot-float"
                />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-extrabold text-slate-900">
                  Siap Membuat Game Kelas yang Seru?
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Atur topik, jenjang kelas, jenis game, dan jumlah soal di panel kiri, lalu klik{' '}
                  <span className="font-bold text-pink-600">Generate Game</span>. Game langsung bisa dimainkan di sini!
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full pt-2">
                <div className="p-3 rounded-xl border border-sky-200 bg-sky-50/70 text-left space-y-1">
                  <HelpCircle className="w-4 h-4 text-sky-600" />
                  <div className="text-xs font-bold text-slate-900">Multiple Choice</div>
                  <div className="text-[11px] text-slate-600">Kuis A–D dengan skor &amp; streak</div>
                </div>
                <div className="p-3 rounded-xl border border-amber-200 bg-amber-50/70 text-left space-y-1">
                  <Shuffle className="w-4 h-4 text-amber-600" />
                  <div className="text-xs font-bold text-slate-900">Word Scramble</div>
                  <div className="text-[11px] text-slate-600">Susun huruf acak interaktif</div>
                </div>
                <div className="p-3 rounded-xl border border-violet-200 bg-violet-50/70 text-left space-y-1">
                  <Layers className="w-4 h-4 text-violet-600" />
                  <div className="text-xs font-bold text-slate-900">Flashcards</div>
                  <div className="text-[11px] text-slate-600">Kartu 3D &amp; audio pelafalan</div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Classroom Fullscreen Modal Overlay (iframe-safe) */}
      {classroomMode && gameData && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto flex items-start justify-center">
          <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-8 my-auto">
            {playerContent}
          </div>
        </div>
      )}
        </>
      )}

      {/* Create / Edit Custom Game Modal */}
      <CustomGameModal
        open={modalOpen}
        activeTeacher={activeTeacher}
        editingGame={editingCustomGame}
        onClose={() => {
          setModalOpen(false);
          setEditingCustomGame(null);
        }}
        onSave={handleSaveCustomGame}
      />
    </div>
  );
}
