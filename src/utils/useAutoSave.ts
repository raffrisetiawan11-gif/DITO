import { useEffect, useRef } from 'react';

export const FORCE_SAVE_EVENT = 'dito:force-save';

export function dispatchForceSave(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FORCE_SAVE_EVENT));
  }
}

/**
 * Listens for the global header "Simpan" button / Ctrl+S shortcut
 * so the active view immediately flushes any pending edits.
 */
export function useForceSaveListener(onForceSave: () => void): void {
  const cbRef = useRef(onForceSave);
  cbRef.current = onForceSave;

  useEffect(() => {
    const handler = () => cbRef.current();
    window.addEventListener(FORCE_SAVE_EVENT, handler);
    return () => window.removeEventListener(FORCE_SAVE_EVENT, handler);
  }, []);
}

/**
 * Debounced auto-save for editor/generator views.
 * - Skips saving until `enabled` is true and `snapshot` actually changes
 *   from the last committed/loaded snapshot.
 * - Also flushes immediately when the global "Simpan" event fires.
 */
export function useDocumentAutoSave(
  enabled: boolean,
  snapshotKey: string | null,
  onCommit: () => void,
  delayMs = 800,
): void {
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;

  const lastSavedKeyRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled || snapshotKey === null) {
      lastSavedKeyRef.current = snapshotKey;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    // First observation of a newly generated or loaded document: record baseline without re-saving
    if (lastSavedKeyRef.current === null) {
      lastSavedKeyRef.current = snapshotKey;
      return;
    }

    if (snapshotKey === lastSavedKeyRef.current) {
      return;
    }

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      lastSavedKeyRef.current = snapshotKey;
      commitRef.current();
    }, delayMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [enabled, snapshotKey, delayMs]);

  useForceSaveListener(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (enabled && snapshotKey !== null) {
      lastSavedKeyRef.current = snapshotKey;
      commitRef.current();
    }
  });
}
