import React, { useEffect, useRef, useState } from 'react';
import { parseApiJsonResponse } from '../utils/apiResponse';
import {
  Send,
  RotateCcw,
  Volume2,
  Trophy,
  Sparkles,
  Search,
  CheckCheck,
  Store,
  HelpCircle,
  SmilePlus,
  Loader2,
  AlertCircle,
  Maximize2,
  Minimize2,
  Award,
  Home,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
} from 'lucide-react';
import type { CustomGameData } from '../types';
import { MASCOT_IMAGE_URL } from '../utils/teachersData';

export type GameMasterMode =
  | 'menu'
  | 'word_spy'
  | 'grammar_detective'
  | 'mystery_shop'
  | 'two_truths_lie'
  | 'emoji_story'
  | 'custom';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  hidden?: boolean;
  xpDelta?: number;
  rank?: string;
  quickReplies?: string[];
  modeAtTurn?: GameMasterMode;
  timestamp: number;
}

interface GameMasterApiResponse {
  reply: string;
  activeMode: GameMasterMode;
  round: number;
  totalRounds: number;
  score: number;
  xpDelta: number;
  rank: string;
  gameOver: boolean;
  quickReplies: string[];
}

const MODE_CARDS: Array<{
  num: string;
  mode: GameMasterMode;
  title: string;
  subtitle: string;
  rounds: string;
  icon: React.ComponentType<{ className?: string }>;
  cardClass: string;
  iconClass: string;
}> = [
  {
    num: '1',
    mode: 'word_spy',
    title: 'Word Spy',
    subtitle: 'Ice Breaking & Vocabulary',
    rounds: '5 Rounds',
    icon: Search,
    cardClass: 'bg-sky-50 border-sky-200 hover:border-sky-400',
    iconClass: 'bg-gradient-to-br from-sky-400 to-blue-600 text-white',
  },
  {
    num: '2',
    mode: 'grammar_detective',
    title: 'Grammar Detective',
    subtitle: 'Fix the Sentence Challenge',
    rounds: '5 Rounds',
    icon: CheckCheck,
    cardClass: 'bg-emerald-50 border-emerald-200 hover:border-emerald-400',
    iconClass: 'bg-gradient-to-br from-emerald-400 to-teal-600 text-white',
  },
  {
    num: '3',
    mode: 'mystery_shop',
    title: 'The Mystery Shop',
    subtitle: 'Fun Canteen Roleplay',
    rounds: '4 Turns',
    icon: Store,
    cardClass: 'bg-amber-50 border-amber-200 hover:border-amber-400',
    iconClass: 'bg-gradient-to-br from-amber-400 to-orange-500 text-white',
  },
  {
    num: '4',
    mode: 'two_truths_lie',
    title: 'Two Truths & a Lie',
    subtitle: 'Reading & Quick Guessing',
    rounds: '5 Rounds',
    icon: HelpCircle,
    cardClass: 'bg-violet-50 border-violet-200 hover:border-violet-400',
    iconClass: 'bg-gradient-to-br from-violet-400 to-purple-600 text-white',
  },
  {
    num: '5',
    mode: 'emoji_story',
    title: 'Emoji Story Challenge',
    subtitle: 'Creative Sentence Builder',
    rounds: '3 Rounds',
    icon: SmilePlus,
    cardClass: 'bg-pink-50 border-pink-200 hover:border-pink-400',
    iconClass: 'bg-gradient-to-br from-pink-400 to-rose-600 text-white',
  },
];

const MODE_LABELS: Record<GameMasterMode, string> = {
  menu: 'Menu Utama',
  word_spy: 'Word Spy',
  grammar_detective: 'Grammar Detective',
  mystery_shop: 'The Mystery Shop',
  two_truths_lie: 'Two Truths & a Lie',
  emoji_story: 'Emoji Story Challenge',
  custom: 'Game Kustom Guru',
};

const INITIAL_WELCOME_TEXT =
  "Hey superstars! 🎉 Welcome to **DITO English Game Master**! Ready for some fun English practice?\n\nPick a mini-game by tapping a card below or typing a number from **1 to 5** (you can type **MENU** anytime to switch games)!";

function buildInitialMessage(): ChatMessage {
  return {
    id: `gm_init_${Date.now()}`,
    role: 'assistant',
    text: INITIAL_WELCOME_TEXT,
    modeAtTurn: 'menu',
    quickReplies: ['1', '2', '3', '4', '5'],
    timestamp: Date.now(),
  };
}

function stripEmojisForSpeech(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const clean = stripEmojisForSpeech(text);
  if (!clean) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'en-US';
    utterance.rate = 0.94;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on unsupported browsers
  }
}

/**
 * Safely renders light **bold** formatting and line breaks as React nodes
 * without any raw HTML injection.
 */
function FormattedChatText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, lineIdx) => {
        if (!line.trim()) {
          return <div key={lineIdx} className="h-1" />;
        }
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={lineIdx} className="m-0">
            {parts.map((part, pIdx) => {
              if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
                return (
                  <strong key={pIdx} className="font-extrabold">
                    {part.slice(2, -2)}
                  </strong>
                );
              }
              return <React.Fragment key={pIdx}>{part}</React.Fragment>;
            })}
          </p>
        );
      })}
    </div>
  );
}

interface GameMasterChatProps {
  customGame?: CustomGameData | null;
  autoStartKey?: number;
  onExitCustomGame?: () => void;
}

export function GameMasterChat({
  customGame = null,
  autoStartKey = 0,
  onExitCustomGame,
}: GameMasterChatProps) {
  const [grade, setGrade] = useState<'7' | '8' | '9'>(() => {
    const g = String(customGame?.grade || '8');
    return g === '7' || g === '9' ? g : '8';
  });
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    customGame ? [] : [buildInitialMessage()],
  );
  const [activeMode, setActiveMode] = useState<GameMasterMode>(customGame ? 'custom' : 'menu');
  const [round, setRound] = useState(0);
  const [totalRounds, setTotalRounds] = useState(0);
  const [score, setScore] = useState(0);
  const [scorePopKey, setScorePopKey] = useState(0);
  const [lastXpGain, setLastXpGain] = useState(0);
  const [currentRank, setCurrentRank] = useState('');
  const [gameOver, setGameOver] = useState(false);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedText, setLastFailedText] = useState('');
  const [classroomMode, setClassroomMode] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastLaunchRef = useRef<string>('');

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  useEffect(() => {
    if (!classroomMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClassroomMode(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [classroomMode]);

  const callGameMasterApi = async (
    payloadMessages: Array<{ role: 'user' | 'assistant'; text: string }>,
    state: {
      activeMode: GameMasterMode;
      score: number;
      round: number;
      totalRounds: number;
      gradeVal: '7' | '8' | '9';
      custom: CustomGameData | null;
    },
    retryText: string,
  ) => {
    setLoading(true);
    setError('');
    setLastFailedText('');
    try {
      const res = await fetch('/api/game-master/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grade: state.gradeVal,
          activeMode: state.activeMode,
          score: state.score,
          round: state.round,
          totalRounds: state.totalRounds,
          customGame: state.custom
            ? {
                title: state.custom.title,
                subjectGrade: state.custom.subjectGrade,
                gameType: state.custom.gameType,
                instructions: state.custom.instructions,
              }
            : undefined,
          messages: payloadMessages,
        }),
      });

      const json = await parseApiJsonResponse<{ data?: GameMasterApiResponse; error?: string }>(
        res,
        'Gagal menghubungi English Game Master. Silakan coba lagi.',
      );
      if (!json.data) {
        throw new Error(json.error || 'Gagal menghubungi English Game Master. Silakan coba lagi.');
      }

      const data = json.data;
      const botMsg: ChatMessage = {
        id: `gm_${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        xpDelta: data.xpDelta,
        rank: data.rank,
        quickReplies: data.quickReplies,
        modeAtTurn: data.activeMode,
        timestamp: Date.now(),
      };

      setMessages((prev) => [...prev, botMsg]);
      setActiveMode(data.activeMode);
      setRound(data.round);
      setTotalRounds(data.totalRounds);
      setGameOver(data.gameOver);
      if (data.rank) setCurrentRank(data.rank);
      else if (data.activeMode === 'menu') setCurrentRank('');

      setScore(data.score);
      if (data.xpDelta > 0) {
        setLastXpGain(data.xpDelta);
        setScorePopKey((k) => k + 1);
      } else {
        setLastXpGain(0);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Terjadi gangguan jaringan saat menghubungi Game Master.',
      );
      setLastFailedText(retryText);
    } finally {
      setLoading(false);
    }
  };

  const launchCustomGame = (game: CustomGameData) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const g: '7' | '8' | '9' = game.grade === '7' || game.grade === '9' ? game.grade : '8';
    setGrade(g);
    setActiveMode('custom');
    setRound(0);
    setTotalRounds(0);
    setScore(0);
    setLastXpGain(0);
    setCurrentRank('');
    setGameOver(false);
    setShowRules(false);
    setInput('');
    const starter: ChatMessage = {
      id: `user_start_${Date.now()}`,
      role: 'user',
      text: '__START_CUSTOM_GAME__',
      hidden: true,
      timestamp: Date.now(),
    };
    setMessages([starter]);
    void callGameMasterApi(
      [{ role: 'user', text: '__START_CUSTOM_GAME__' }],
      {
        activeMode: 'custom',
        score: 0,
        round: 0,
        totalRounds: 0,
        gradeVal: g,
        custom: game,
      },
      '__START_CUSTOM_GAME__',
    );
  };

  // Auto-launch AI when a teacher clicks "Mainkan" on their custom game
  useEffect(() => {
    if (!customGame) {
      lastLaunchRef.current = '';
      return;
    }
    const signature = `${customGame.title}|${customGame.instructions}|${autoStartKey}`;
    if (lastLaunchRef.current === signature) return;
    lastLaunchRef.current = signature;
    launchCustomGame(customGame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customGame, autoStartKey]);

  const handleResetToMenu = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (customGame) {
      if (onExitCustomGame) {
        onExitCustomGame();
        return;
      }
      launchCustomGame(customGame);
      return;
    }
    setMessages([buildInitialMessage()]);
    setActiveMode('menu');
    setRound(0);
    setTotalRounds(0);
    setScore(0);
    setLastXpGain(0);
    setCurrentRank('');
    setGameOver(false);
    setError('');
    setLastFailedText('');
    setInput('');
    inputRef.current?.focus();
  };

  const sendMessage = async (rawText: string, options?: { isRetry?: boolean }) => {
    const text = rawText.trim();
    if (!text || loading) return;

    setInput('');
    const isMenuCmd = !customGame && text.toUpperCase() === 'MENU';

    let nextMessages = messages;
    if (!options?.isRetry) {
      const userMsg: ChatMessage = {
        id: `user_${Date.now()}`,
        role: 'user',
        text,
        hidden: text === '__START_CUSTOM_GAME__',
        timestamp: Date.now(),
      };
      nextMessages = [...messages, userMsg];
      setMessages(nextMessages);
    }

    const payloadMessages = nextMessages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    await callGameMasterApi(
      payloadMessages,
      {
        activeMode: isMenuCmd ? 'menu' : customGame ? 'custom' : activeMode,
        score: isMenuCmd ? 0 : score,
        round: isMenuCmd ? 0 : round,
        totalRounds: isMenuCmd ? 0 : totalRounds,
        gradeVal: grade,
        custom: customGame,
      },
      text,
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const visibleMessages = messages.filter((m) => !m.hidden);
  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const activeQuickReplies =
    activeMode === 'menu' && !customGame
      ? []
      : lastAssistantMsg?.quickReplies && lastAssistantMsg.quickReplies.length > 0
        ? lastAssistantMsg.quickReplies
        : customGame
          ? ['Hint (Bantu)', 'Ulangi Game']
          : ['Hint (Bantu)', 'MENU'];

  const progressPct =
    totalRounds > 0 ? Math.min(100, Math.round((round / totalRounds) * 100)) : 0;

  const chatCardContent = (
    <div
      className={`flex flex-col bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden ${
        classroomMode ? 'h-[calc(100vh-3rem)] max-h-[860px]' : 'h-[620px] sm:h-[660px]'
      }`}
    >
      {/* Live Game HUD Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-[#0c1a3f] text-white border-b border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white p-0.5 ring-2 ring-amber-300/70 shrink-0 overflow-hidden">
            <img
              src={MASCOT_IMAGE_URL}
              alt="DITO Game Master"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold truncate">
                {customGame ? customGame.title : 'English Game Master'}
              </span>
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-white/15 text-amber-200 text-[10px] font-bold shrink-0">
                {customGame ? 'Game Kustom' : MODE_LABELS[activeMode]}
              </span>
            </div>
            <div className="text-[11px] text-slate-300 flex items-center gap-2 truncate">
              <span>{customGame ? customGame.subjectGrade : `CEFR A2 · SMP Grade ${grade}`}</span>
              {totalRounds > 0 && (
                <>
                  <span>·</span>
                  <span className="font-mono tabular-nums text-amber-200 font-semibold shrink-0">
                    {activeMode === 'mystery_shop' ? 'Turn' : 'Round'} {Math.min(round, totalRounds)}/{totalRounds}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Grade Switcher (only for default 5 mini-games) */}
          {!customGame && (
            <select
              aria-label="Pilih kelas"
              value={grade}
              onChange={(e) => setGrade(e.target.value as '7' | '8' | '9')}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-amber-300/50 cursor-pointer"
            >
              <option value="7" className="text-slate-900">Grade 7</option>
              <option value="8" className="text-slate-900">Grade 8</option>
              <option value="9" className="text-slate-900">Grade 9</option>
            </select>
          )}

          {/* Live XP Pill */}
          <div
            key={scorePopKey}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-400 text-[#0c1a3f] text-xs font-extrabold font-mono tabular-nums ${
              lastXpGain > 0 ? 'animate-game-pop' : ''
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            {score} XP
            {lastXpGain > 0 && (
              <span className="text-[10px] font-bold text-emerald-900 bg-emerald-200 px-1.5 py-0.2 rounded-full">
                +{lastXpGain}
              </span>
            )}
          </div>

          {customGame ? (
            <>
              <button
                type="button"
                onClick={() => launchCustomGame(customGame)}
                disabled={loading}
                title="Ulangi Game dari awal"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ulangi</span>
              </button>
              <button
                type="button"
                onClick={handleResetToMenu}
                title="Kembali ke Game Saya / 5 Mini-Games"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleResetToMenu}
              title="Kembali ke Menu Utama & Reset Skor"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setClassroomMode((m) => !m)}
            title={classroomMode ? 'Tutup Layar Penuh' : 'Mode Kelas Layar Penuh'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-xs font-semibold text-amber-200 hover:bg-white/20 cursor-pointer"
          >
            {classroomMode ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Custom Game Rules Strip */}
      {customGame && (
        <div className="bg-amber-50/80 border-b border-amber-200/80 px-4 py-2 text-xs text-amber-950 shrink-0">
          <button
            type="button"
            onClick={() => setShowRules((v) => !v)}
            className="w-full flex items-center justify-between gap-2 font-semibold cursor-pointer text-left"
          >
            <span className="truncate">
              Instruksi Guru: <span className="font-normal opacity-85">{customGame.instructions.slice(0, 90)}{customGame.instructions.length > 90 ? '...' : ''}</span>
            </span>
            {showRules ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>
          {showRules && (
            <div className="mt-2 pt-2 border-t border-amber-200/80 whitespace-pre-wrap text-slate-700 leading-relaxed max-h-36 overflow-y-auto">
              {customGame.instructions}
            </div>
          )}
        </div>
      )}

      {/* Round Progress Bar */}
      {totalRounds > 0 && (
        <div className="h-1.5 w-full bg-slate-100 shrink-0">
          <div
            className="h-full bg-gradient-to-r from-pink-500 via-amber-400 to-emerald-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {/* Scrollable Chat Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-4 bg-slate-50/70">
        {visibleMessages.map((msg, idx) => {
          const isBot = msg.role === 'assistant';
          const showMenuCards = !customGame && isBot && idx === 0 && activeMode === 'menu';

          return (
            <div key={msg.id} className="space-y-3 animate-game-fade-up">
              <div className={`flex items-end gap-2.5 ${isBot ? 'justify-start' : 'justify-end'}`}>
                {isBot && (
                  <div className="w-8 h-8 rounded-xl bg-white border border-amber-200 p-0.5 shrink-0 overflow-hidden shadow-xs">
                    <img
                      src={MASCOT_IMAGE_URL}
                      alt="DITO"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}

                <div
                  className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm shadow-xs ${
                    isBot
                      ? 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                      : 'bg-[#0c1a3f] text-white rounded-br-sm'
                  }`}
                >
                  <FormattedChatText text={msg.text} />

                  {isBot && (msg.xpDelta ? msg.xpDelta > 0 : false) && (
                    <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                        <Sparkles className="w-3 h-3" />+{msg.xpDelta} XP
                      </span>
                      {msg.rank && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-bold">
                          <Award className="w-3 h-3" />
                          Rank: {msg.rank}
                        </span>
                      )}
                    </div>
                  )}

                  {isBot && !(msg.xpDelta && msg.xpDelta > 0) && msg.rank && (
                    <div className="mt-2 pt-2 border-t border-slate-100">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-bold">
                        <Award className="w-3 h-3" />
                        Rank: {msg.rank}
                      </span>
                    </div>
                  )}

                  {isBot && (
                    <div className="mt-2 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => speakEnglish(msg.text)}
                        title="Dengarkan pengucapan Bahasa Inggris"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-slate-500 hover:text-[#0c1a3f] hover:bg-slate-100 cursor-pointer"
                      >
                        <Volume2 className="w-3 h-3" />
                        Listen
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Interactive 5 Mini-Game Cards on Welcome Message */}
              {showMenuCards && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pl-0 sm:pl-10">
                  {MODE_CARDS.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.num}
                        type="button"
                        disabled={loading}
                        onClick={() => void sendMessage(`${card.num}. ${card.title}`)}
                        className={`group p-3.5 rounded-xl border-2 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm disabled:opacity-50 cursor-pointer ${card.cardClass}`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs transition-transform group-hover:scale-105 ${card.iconClass}`}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 leading-tight">
                              {card.num}. {card.title}
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                              {card.subtitle}
                            </div>
                            <div className="text-[10px] font-bold text-slate-500 mt-1">
                              {card.rounds}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {loading && (
          <div className="flex items-center gap-2.5 justify-start animate-game-fade-up">
            <div className="w-8 h-8 rounded-xl bg-white border border-amber-200 p-0.5 shrink-0 overflow-hidden shadow-xs">
              <img
                src={MASCOT_IMAGE_URL}
                alt="DITO berpikir"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain animate-mascot-wave"
              />
            </div>
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl rounded-bl-sm bg-white border border-slate-200 text-xs font-medium text-slate-600 shadow-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-600" />
              Game Master is thinking...
            </div>
          </div>
        )}

        {gameOver && activeMode !== 'menu' && (
          <div className="rounded-2xl bg-[#0c1a3f] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-game-pop">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-amber-400 text-[#0c1a3f] flex items-center justify-center shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm font-extrabold">
                  Game Complete! Final Score: <span className="text-amber-300">{score} XP</span>
                </div>
                <div className="text-xs text-slate-300">
                  {currentRank
                    ? `Your Rank: ${currentRank} · Pick another game to keep earning XP!`
                    : 'Ready for another challenge? Choose a new mini-game!'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => (customGame ? launchCustomGame(customGame) : handleResetToMenu())}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 text-[#0c1a3f] text-xs font-extrabold hover:bg-amber-300 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {customGame ? 'Main Lagi' : 'Play Another Game'}
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </span>
            {lastFailedText && (
              <button
                type="button"
                onClick={() => void sendMessage(lastFailedText, { isRetry: true })}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer shrink-0"
              >
                Coba Lagi
              </button>
            )}
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Quick Reply Chips + Input Bar */}
      <div className="p-3 sm:p-4 bg-white border-t border-slate-200 space-y-2.5 shrink-0">
        {activeQuickReplies.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {activeQuickReplies.map((reply) => (
              <button
                key={reply}
                type="button"
                disabled={loading}
                onClick={() => {
                  const upper = reply.trim().toUpperCase();
                  if (upper === 'MENU') {
                    handleResetToMenu();
                  } else if (customGame && upper === 'ULANGI GAME') {
                    launchCustomGame(customGame);
                  } else {
                    void sendMessage(reply);
                  }
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors disabled:opacity-50 cursor-pointer ${
                  reply.toUpperCase().includes('MENU') || reply.toUpperCase().includes('ULANGI')
                    ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                    : reply.toLowerCase().includes('hint') || reply.toLowerCase().includes('bantu')
                      ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                      : 'bg-pink-50 border-pink-200 text-pink-800 hover:bg-pink-100'
                }`}
              >
                {reply}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
            placeholder={
              activeMode === 'menu'
                ? 'Ketik angka 1–5 untuk mulai game...'
                : 'Ketik jawabanmu dalam Bahasa Inggris (atau "hint" / "MENU")...'
            }
            className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-xl bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-600 text-white text-sm font-bold hover:from-pink-600 hover:to-rose-700 disabled:opacity-40 disabled:cursor-not-allowed shadow-xs cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
      </div>
    </div>
  );

  if (classroomMode) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs p-3 sm:p-6 flex items-center justify-center">
        <div className="w-full max-w-4xl">{chatCardContent}</div>
      </div>
    );
  }

  return chatCardContent;
}
