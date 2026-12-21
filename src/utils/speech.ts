let activeUtterance: SpeechSynthesisUtterance | null = null;
let pendingSpeakTimer: number | null = null;

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function pickEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang === 'en-US' && /natural|google|samantha|aria|zira|jenny/i.test(v.name)) ||
    voices.find((v) => v.lang === 'en-GB' && /natural|google|serena|kate|libby/i.test(v.name)) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    null
  );
}

function clearPendingTimer(): void {
  if (pendingSpeakTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
}

export function stopSpeech(): void {
  clearPendingTimer();
  activeUtterance = null;
  if (isSpeechSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech cleanup errors
    }
  }
}

/**
 * Unlocks Web Speech API inside a synchronous user gesture (e.g. Login button click)
 * so delayed playback after an async login fetch is not blocked by Chrome/Safari/iOS.
 */
export function unlockSpeech(): void {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.resume();
    if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
      const primer = new SpeechSynthesisUtterance(' ');
      primer.volume = 0;
      primer.rate = 10;
      primer.lang = 'en-US';
      window.speechSynthesis.speak(primer);
    }
  } catch {
    // Ignore autoplay unlock errors
  }
}

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason?: string) => void;
}

export function speakEnglishText(text: string, callbacks?: SpeakCallbacks): void {
  if (!isSpeechSupported() || !text.trim()) {
    callbacks?.onError?.('unsupported');
    return;
  }

  clearPendingTimer();

  const runSpeak = () => {
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 1.0;
      utterance.pitch = 1.04;
      utterance.volume = 1;

      const voices = window.speechSynthesis.getVoices();
      const chosen = pickEnglishVoice(voices);
      if (chosen) {
        utterance.voice = chosen;
        utterance.lang = chosen.lang;
      }

      utterance.onstart = () => {
        callbacks?.onStart?.();
      };
      utterance.onend = () => {
        if (activeUtterance === utterance) {
          activeUtterance = null;
        }
        callbacks?.onEnd?.();
      };
      utterance.onerror = (event) => {
        if (activeUtterance === utterance) {
          activeUtterance = null;
        }
        // Treat explicit cancel/interrupt silently unless blocked
        const errCode = (event as SpeechSynthesisErrorEvent | undefined)?.error || '';
        if (errCode === 'canceled' || errCode === 'interrupted') {
          callbacks?.onEnd?.();
          return;
        }
        callbacks?.onError?.(errCode);
      };

      // Hold reference globally so Chrome garbage collection never cuts speech mid-sentence
      activeUtterance = utterance;
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utterance);
    } catch {
      activeUtterance = null;
      callbacks?.onError?.('exception');
    }
  };

  // Avoid Chrome's silent drop bug when cancel() is immediately followed by speak()
  const wasBusy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
  if (wasBusy) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    pendingSpeakTimer = window.setTimeout(() => {
      pendingSpeakTimer = null;
      runSpeak();
    }, 80);
  } else {
    runSpeak();
  }
}
