import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

export const PROFIL_LULUSAN_OPTIONS = [
  'Keimanan dan Ketakwaan terhadap Tuhan YME',
  'Kewargaan',
  'Penalaran Kritis',
  'Kreativitas',
  'Kolaborasi',
  'Kemandirian',
  'Kesehatan',
  'Komunikasi',
] as const;

export function parseProfilString(raw: string): string[] {
  if (!raw) return [];
  const lower = raw.toLowerCase();
  const matched = PROFIL_LULUSAN_OPTIONS.filter((opt) => {
    const short = opt.toLowerCase().split(' ')[0];
    return lower.includes(opt.toLowerCase()) || (short.length >= 5 && lower.includes(short));
  });
  return matched;
}

interface ProfilLulusanDropdownProps {
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  compact?: boolean;
  align?: 'left' | 'right';
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
}

export function ProfilLulusanDropdown({
  selected,
  onChange,
  placeholder = 'Pilih Dimensi Profil Lulusan...',
  compact = false,
  align = 'left',
}: ProfilLulusanDropdownProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const desiredWidth = Math.min(Math.max(rect.width, 288), window.innerWidth - 24);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 280 && rect.top > spaceBelow;

    let left = align === 'right' ? rect.right - desiredWidth : rect.left;
    if (left + desiredWidth > window.innerWidth - 12) {
      left = window.innerWidth - desiredWidth - 12;
    }
    if (left < 12) left = 12;

    if (openUpward) {
      setCoords({ bottom: window.innerHeight - rect.top + 6, left, width: desiredWidth });
    } else {
      setCoords({ top: rect.bottom + 6, left, width: desiredWidth });
    }
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, updatePosition]);

  const toggle = (item: string) => {
    if (selected.includes(item)) {
      onChange(selected.filter((x) => x !== item));
    } else {
      onChange([...selected, item]);
    }
  };

  const labelText =
    selected.length === 0
      ? placeholder
      : selected.length <= 2
        ? selected.join(', ')
        : `${selected.length} dimensi dipilih`;

  return (
    <div className="relative w-full font-sans">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full flex items-center justify-between gap-2 text-left bg-white border border-slate-300 rounded-md transition-colors hover:border-[#0f1f4b]/60 focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 cursor-pointer ${
          compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-2 text-sm'
        }`}
      >
        <span className={`truncate ${selected.length === 0 ? 'text-slate-400' : 'text-slate-900'}`}>
          {labelText}
        </span>
        <ChevronDown
          className={`shrink-0 text-slate-500 transition-transform ${
            compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
          } ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-multiselectable="true"
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
              width: coords.width,
              zIndex: 9999,
            }}
            className="bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden font-sans"
          >
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-700">8 Dimensi Profil Lulusan</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChange([...PROFIL_LULUSAN_OPTIONS])}
                  className="text-[#0f1f4b] font-medium hover:underline cursor-pointer"
                >
                  Pilih semua
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="text-slate-500 hover:text-red-600 cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>
            <div className="max-h-64 overflow-y-auto py-1 divide-y divide-slate-100">
              {PROFIL_LULUSAN_OPTIONS.map((opt) => {
                const checked = selected.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    role="option"
                    aria-selected={checked}
                    onClick={() => toggle(opt)}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                      checked ? 'bg-[#0f1f4b]/5 text-[#0f1f4b] font-semibold' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="leading-snug">{opt}</span>
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        checked
                          ? 'bg-[#0f1f4b] border-[#0f1f4b] text-amber-300'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
