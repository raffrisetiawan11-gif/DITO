import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Volume2, VolumeX } from 'lucide-react';
import {
  MASCOT_IMAGE_URL,
  buildWelcomeGreeting,
  type TeacherAccount,
} from '../utils/teachersData';
import { isSpeechSupported, speakEnglishText, stopSpeech } from '../utils/speech';

interface WelcomeMascotOverlayProps {
  teacher: TeacherAccount;
  onContinue: () => void;
  mode?: 'welcome' | 'preview';
}

const DISPLAY_DURATION_MS = 5500;

export function WelcomeMascotOverlay({
  teacher,
  onContinue,
  mode = 'welcome',
}: WelcomeMascotOverlayProps) {
  const isPreview = mode === 'preview';
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [blockedHint, setBlockedHint] = useState(false);
  const speechSupported = isSpeechSupported();

  // Keep latest callback in a ref so parent re-renders (e.g. workspace finishing load)
  // never trigger effect cleanup and cancel the welcome greeting mid-speech.
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  const greetingText = buildWelcomeGreeting(teacher);

  const playGreeting = useCallback(() => {
    if (!speechSupported) return;
    setBlockedHint(false);
    speakEnglishText(greetingText, {
      onStart: () => {
        setSpeaking(true);
        setBlockedHint(false);
      },
      onEnd: () => {
        setSpeaking(false);
      },
      onError: (reason) => {
        setSpeaking(false);
        if (reason === 'not-allowed' || reason === 'audio-busy') {
          setBlockedHint(true);
        }
      },
    });
  }, [speechSupported, greetingText]);

  // Speak greeting once on mount (handles async voice list loading and StrictMode cleanly)
  useEffect(() => {
    if (!speechSupported) return;

    let cancelled = false;
    let started = false;

    const trigger = () => {
      if (cancelled || started) return;
      started = true;
      playGreeting();
    };

    const voices = window.speechSynthesis.getVoices();
    let voiceHandler: (() => void) | null = null;
    let waitTimer: number | null = null;

    if (voices.length > 0) {
      waitTimer = window.setTimeout(trigger, 60);
    } else {
      voiceHandler = () => trigger();
      window.speechSynthesis.addEventListener?.('voiceschanged', voiceHandler);
      waitTimer = window.setTimeout(trigger, 280);
    }

    return () => {
      cancelled = true;
      if (voiceHandler) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', voiceHandler);
      }
      if (waitTimer !== null) {
        window.clearTimeout(waitTimer);
      }
      stopSpeech();
    };
  }, [speechSupported, playGreeting]);

  // Auto-advance timer (mount-scoped so parent re-renders never reset it or stop speech)
  useEffect(() => {
    if (isPreview) return;

    const timer = window.setTimeout(() => {
      stopSpeech();
      onContinueRef.current();
    }, DISPLAY_DURATION_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isPreview]);

  const handleToggleMuteOrReplay = () => {
    if (muted) {
      setMuted(false);
      playGreeting();
      return;
    }
    if (speaking) {
      stopSpeech();
      setSpeaking(false);
      setMuted(true);
      return;
    }
    // Not currently speaking (finished or blocked): replay immediately inside user gesture
    playGreeting();
  };

  const handleContinueClick = () => {
    stopSpeech();
    setSpeaking(false);
    onContinueRef.current();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome back"
      className="fixed inset-0 z-50 bg-[#0c1a3f]/80 backdrop-blur-xs flex items-center justify-center p-4 animate-overlay-fade"
    >
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-amber-300/60 overflow-hidden">
        {/* Top subtle navy accent strip */}
        <div className="h-1.5 w-full bg-[#0f1f4b]" />

        <div className="p-6 sm:p-8 flex flex-col items-center text-center">
          {/* Speech Bubble */}
          <div className="relative w-full bg-amber-50 border-2 border-amber-300/90 rounded-2xl px-5 py-4 shadow-xs animate-bubble-pop mb-5">
            <p className="text-sm sm:text-base font-semibold text-[#0c1a3f] leading-relaxed">
              &ldquo;{greetingText}&rdquo;
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-600">
              <span>DITO · Digital Teacher Organizer</span>
              {speechSupported && (
                <>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={handleToggleMuteOrReplay}
                    className="inline-flex items-center gap-1 text-[#0f1f4b] font-semibold hover:underline cursor-pointer"
                    title={
                      muted
                        ? 'Aktifkan suara DITO'
                        : speaking
                          ? 'Hentikan suara'
                          : 'Putar suara sapaan'
                    }
                  >
                    {muted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2
                        className={`w-3.5 h-3.5 ${speaking ? 'animate-pulse text-amber-600' : ''}`}
                      />
                    )}
                    <span>
                      {muted
                        ? 'Suara nonaktif'
                        : speaking
                          ? 'Berbicara...'
                          : blockedHint
                            ? 'Klik untuk putar suara'
                            : 'Putar ulang suara'}
                    </span>
                  </button>
                </>
              )}
            </div>
            {/* Bubble tail pointing down toward mascot */}
            <div
              aria-hidden="true"
              className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-5 h-5 bg-amber-50 border-r-2 border-b-2 border-amber-300/90 rotate-45"
            />
          </div>

          {/* Animated Mascot */}
          <div className="w-40 h-40 sm:w-48 sm:h-48 flex items-center justify-center mb-4">
            <img
              src={MASCOT_IMAGE_URL}
              alt="Dito menyapa guru"
              className="w-full h-full object-contain animate-mascot-wave"
            />
          </div>

          {/* Action button */}
          <button
            type="button"
            onClick={handleContinueClick}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] transition-colors cursor-pointer"
          >
            {isPreview ? 'Tutup Pratinjau' : 'Continue to Dashboard'}
            {!isPreview && <ArrowRight className="w-4 h-4 text-amber-300" />}
          </button>
        </div>

        {/* Countdown progress bar (welcome mode only) */}
        {!isPreview && (
          <div className="h-1 w-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-amber-400 animate-progress-shrink origin-left"
              style={{ animationDuration: `${DISPLAY_DURATION_MS}ms` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
