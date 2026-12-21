import React from 'react';
import {
  LayoutDashboard,
  Building2,
  BookMarked,
  Table2,
  BookOpen,
  FilePenLine,
  ClipboardList,
  BarChart3,
  Award,
  Archive,
  Sparkles,
  Gamepad2,
  ShieldCheck,
  X,
  LogOut,
} from 'lucide-react';
import type { NavRoute, SchoolProfile } from '../types';
import { MASCOT_IMAGE_URL, type TeacherAccount } from '../utils/teachersData';

interface NavItem {
  id: NavRoute;
  label: string;
  section?: string;
  icon: React.ComponentType<{ className?: string }>;
  tileIdle: string;
  tileActive: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Beranda',
    icon: LayoutDashboard,
    tileIdle: 'bg-sky-500/20 text-sky-300',
    tileActive: 'bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-sm',
  },
  {
    id: 'profil',
    label: 'Profil & Kop Surat',
    icon: Building2,
    tileIdle: 'bg-amber-500/20 text-amber-300',
    tileActive: 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm',
  },
  {
    id: 'cover',
    label: 'Cover Perangkat',
    section: 'Penyusun Dokumen',
    icon: BookMarked,
    tileIdle: 'bg-rose-500/20 text-rose-300',
    tileActive: 'bg-gradient-to-br from-rose-400 to-pink-600 text-white shadow-sm',
  },
  {
    id: 'perangkat',
    label: 'CP, ATP, Prota & KKTP',
    icon: Table2,
    tileIdle: 'bg-emerald-500/20 text-emerald-300',
    tileActive: 'bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-sm',
  },
  {
    id: 'modul',
    label: 'Modul Ajar',
    icon: BookOpen,
    tileIdle: 'bg-indigo-500/20 text-indigo-300',
    tileActive: 'bg-gradient-to-br from-indigo-400 to-violet-600 text-white shadow-sm',
  },
  {
    id: 'lkpd',
    label: 'Materi & LKPD',
    icon: FilePenLine,
    tileIdle: 'bg-orange-500/20 text-orange-300',
    tileActive: 'bg-gradient-to-br from-orange-400 to-amber-600 text-white shadow-sm',
  },
  {
    id: 'soal',
    label: 'Soal & Kisi-Kisi',
    icon: ClipboardList,
    tileIdle: 'bg-cyan-500/20 text-cyan-300',
    tileActive: 'bg-gradient-to-br from-cyan-400 to-sky-600 text-white shadow-sm',
  },
  {
    id: 'analisis',
    label: 'Analisis Butir Soal',
    section: 'Evaluasi & Alat',
    icon: BarChart3,
    tileIdle: 'bg-teal-500/20 text-teal-300',
    tileActive: 'bg-gradient-to-br from-teal-400 to-emerald-600 text-white shadow-sm',
  },
  {
    id: 'penunjang',
    label: 'Rubrik & Vocab Bank',
    icon: Award,
    tileIdle: 'bg-yellow-500/20 text-yellow-300',
    tileActive: 'bg-gradient-to-br from-yellow-400 to-amber-500 text-slate-900 shadow-sm',
  },
  {
    id: 'prompt',
    label: 'Generator Prompt',
    icon: Sparkles,
    tileIdle: 'bg-violet-500/20 text-violet-300',
    tileActive: 'bg-gradient-to-br from-violet-400 to-purple-600 text-white shadow-sm',
  },
  {
    id: 'game',
    label: 'Interactive Game Builder',
    icon: Gamepad2,
    tileIdle: 'bg-pink-500/20 text-pink-300',
    tileActive: 'bg-gradient-to-br from-pink-400 to-rose-600 text-white shadow-sm',
  },
  {
    id: 'arsip',
    label: 'Arsip & Backup',
    icon: Archive,
    tileIdle: 'bg-fuchsia-500/20 text-fuchsia-300',
    tileActive: 'bg-gradient-to-br from-fuchsia-400 to-purple-600 text-white shadow-sm',
  },
];

const ADMIN_NAV_ITEM: NavItem = {
  id: 'master-data',
  label: 'Master Data Guru',
  section: 'Administrasi',
  icon: ShieldCheck,
  tileIdle: 'bg-amber-500/20 text-amber-300',
  tileActive: 'bg-gradient-to-br from-amber-400 to-orange-500 text-[#0c1a3f] shadow-sm',
};

interface SidebarProps {
  active: NavRoute;
  onSelect: (route: NavRoute) => void;
  profile: SchoolProfile;
  activeTeacher: TeacherAccount;
  isAdmin?: boolean;
  onLogout: () => void;
  docCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  active,
  onSelect,
  profile,
  activeTeacher,
  isAdmin = false,
  onLogout,
  docCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems = isAdmin ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS;
  const handleSelect = (id: NavRoute) => {
    onSelect(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[#0c1a3f] text-slate-200 select-none">
      {/* Brand Lockup with DITO Mascot */}
      <div className="px-4 pt-4 pb-3.5 border-b border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-white p-0.5 ring-2 ring-amber-300/60 shadow-sm shrink-0 overflow-hidden">
            <img
              src={MASCOT_IMAGE_URL}
              alt="DITO"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="text-base font-extrabold tracking-tight text-white whitespace-nowrap truncate leading-tight">
              DITO
            </div>
            <div className="text-[11px] text-amber-200/90 whitespace-nowrap truncate leading-tight mt-0.5">
              Digital Teacher Organizer
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup navigasi"
          className="lg:hidden p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Colorful Icon Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Navigasi Utama">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <React.Fragment key={item.id}>
              {item.section && (
                <div className="px-2.5 pt-4 pb-1 text-[11px] font-semibold tracking-wide text-slate-400/90">
                  {item.section}
                </div>
              )}
              <button
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`group w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] font-medium transition-all duration-150 text-left cursor-pointer ${
                  isActive
                    ? 'bg-white/14 text-white ring-1 ring-white/20 shadow-xs'
                    : 'text-slate-200/90 hover:text-white hover:bg-white/8'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                      isActive ? item.tileActive : item.tileIdle
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="whitespace-nowrap truncate">{item.label}</span>
                </span>
                {item.id === 'arsip' && docCount > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-amber-200/90 shrink-0 pr-0.5">
                    {docCount}
                  </span>
                )}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      {/* Active Teacher & School Context Footer */}
      <div className="p-4 border-t border-white/10 bg-[#091433] space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-white/95 p-0.5 shrink-0 overflow-hidden">
            <img
              src={MASCOT_IMAGE_URL}
              alt="DITO"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {activeTeacher.fullName}
              </div>
              {isAdmin && (
                <span className="px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 text-[9.5px] font-bold uppercase shrink-0">
                  Admin
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {activeTeacher.school} · {profile.tahunAjaran}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-white/15 text-slate-200 hover:bg-red-500/20 hover:border-red-300/40 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Logout / Ganti Akun
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="no-print hidden lg:block w-[264px] shrink-0 h-screen sticky top-0 border-r border-slate-800/40">
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[276px] max-w-[85vw] h-full shadow-2xl z-10">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
