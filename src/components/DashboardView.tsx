import React, { useRef } from 'react';
import {
  BookMarked,
  Table2,
  BookOpen,
  FilePenLine,
  ClipboardList,
  BarChart3,
  Award,
  Building2,
  ArrowRight,
  Download,
  FolderUp,
  Trash2,
  LogOut,
  Sparkles,
  Gamepad2,
  ShieldCheck,
} from 'lucide-react';
import type { NavRoute, SavedDocument, SchoolProfile } from '../types';
import { MASCOT_IMAGE_URL, getGreetingName, type TeacherAccount } from '../utils/teachersData';

const CATEGORY_LABEL: Record<SavedDocument['category'], string> = {
  perangkat: 'Perangkat Ajar',
  modul: 'Modul Ajar',
  lkpd: 'Materi & LKPD',
  soal: 'Soal & Kisi-Kisi',
  vocab: 'Vocab Bank',
  prompt: 'Prompt Gemini',
  game: 'Game Interaktif',
};

interface DashboardViewProps {
  profile: SchoolProfile;
  activeTeacher: TeacherAccount;
  isAdmin?: boolean;
  onLogout: () => void;
  documents: SavedDocument[];
  onNavigate: (route: NavRoute) => void;
  onOpenDocument: (doc: SavedDocument) => void;
  onDeleteDocument: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
}

export function DashboardView({
  profile,
  activeTeacher,
  isAdmin = false,
  onLogout,
  documents,
  onNavigate,
  onOpenDocument,
  onDeleteDocument,
  onExportBackup,
  onImportBackup,
}: DashboardViewProps) {
  const backupRef = useRef<HTMLInputElement>(null);
  const nickname = getGreetingName(activeTeacher);

  const counts = {
    total: documents.length,
    perangkat: documents.filter((d) => d.category === 'perangkat').length,
    modul: documents.filter((d) => d.category === 'modul').length,
    lkpd: documents.filter((d) => d.category === 'lkpd').length,
    soal: documents.filter((d) => d.category === 'soal').length,
  };

  const quickActions: Array<{
    id: NavRoute;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    iconBg: string;
    hoverBorder: string;
    ctaColor: string;
  }> = [
    {
      id: 'cover',
      title: 'Cover Perangkat Ajar',
      desc: 'Desain sampul A4 siap jilid lengkap logo & identitas sekolah.',
      icon: BookMarked,
      iconBg: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-sm',
      hoverBorder: 'hover:border-rose-300',
      ctaColor: 'text-rose-700',
    },
    {
      id: 'perangkat',
      title: 'CP, ATP, Prota, Promes & KKTP',
      desc: 'Susun perangkat tahunan & semester terstruktur untuk Kelas 7–9.',
      icon: Table2,
      iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm',
      hoverBorder: 'hover:border-emerald-300',
      ctaColor: 'text-emerald-700',
    },
    {
      id: 'modul',
      title: 'Modul Ajar',
      desc: 'Pendekatan Pembelajaran Mendalam & STEM, format sederhana siap pakai.',
      icon: BookOpen,
      iconBg: 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm',
      hoverBorder: 'hover:border-indigo-300',
      ctaColor: 'text-indigo-700',
    },
    {
      id: 'lkpd',
      title: 'Materi Ajar & LKPD',
      desc: 'Bahan ajar bilingual, kosakata, grammar focus, dan lembar kerja siswa.',
      icon: FilePenLine,
      iconBg: 'bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm',
      hoverBorder: 'hover:border-orange-300',
      ctaColor: 'text-orange-700',
    },
    {
      id: 'soal',
      title: 'Soal & Kisi-Kisi',
      desc: 'Kisi-kisi selaras, naskah stimulus Inggris, kunci & penskoran.',
      icon: ClipboardList,
      iconBg: 'bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-sm',
      hoverBorder: 'hover:border-cyan-300',
      ctaColor: 'text-cyan-700',
    },
    {
      id: 'analisis',
      title: 'Analisis Butir Soal & Nilai',
      desc: 'Statistik tingkat kesukaran, daya pembeda, pengecoh & remedial.',
      icon: BarChart3,
      iconBg: 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-sm',
      hoverBorder: 'hover:border-teal-300',
      ctaColor: 'text-teal-700',
    },
    {
      id: 'penunjang',
      title: 'Rubrik & Vocab Bank',
      desc: 'Kalkulator rubrik Speaking/Writing dan bank kosakata tingkat SMP.',
      icon: Award,
      iconBg: 'bg-gradient-to-br from-yellow-400 to-amber-500 text-slate-900 shadow-sm',
      hoverBorder: 'hover:border-amber-300',
      ctaColor: 'text-amber-700',
    },
    {
      id: 'prompt',
      title: 'Generator Prompt Gemini',
      desc: 'Susun, edit bebas, dan salin prompt Modul, Soal, LKPD & revisi draf ke Gemini.',
      icon: Sparkles,
      iconBg: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-sm',
      hoverBorder: 'hover:border-violet-300',
      ctaColor: 'text-violet-700',
    },
    {
      id: 'game',
      title: 'Interactive Game Builder',
      desc: 'Buat kuis pilihan ganda, word scramble & flashcards interaktif siap main di kelas.',
      icon: Gamepad2,
      iconBg: 'bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-sm',
      hoverBorder: 'hover:border-pink-300',
      ctaColor: 'text-pink-700',
    },
    ...(isAdmin
      ? [
          {
            id: 'master-data' as NavRoute,
            title: 'Master Data Guru (Admin)',
            desc: 'Kelola akun guru, username, password, dan sapaan karakter DITO.',
            icon: ShieldCheck,
            iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm',
            hoverBorder: 'hover:border-amber-300',
            ctaColor: 'text-amber-700',
          },
        ]
      : []),
    {
      id: 'profil',
      title: 'Profil & Kop Surat Sekolah',
      desc: 'Atur identitas Pemda, sekolah, guru, kepsek, dan upload dual logo.',
      icon: Building2,
      iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-sm',
      hoverBorder: 'hover:border-amber-300',
      ctaColor: 'text-amber-700',
    },
  ];

  const recentDocs = [...documents]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 6);

  return (
    <div className="space-y-8">
      {/* Hero Banner with DITO Character */}
      <section className="rounded-2xl bg-[#0c1a3f] text-white p-6 sm:p-8 border border-[#1a2f66] overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 max-w-2xl">
            <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white p-1.5 border-2 border-amber-300/80 shadow-md shrink-0 flex items-center justify-center overflow-hidden">
              <img
                src={MASCOT_IMAGE_URL}
                alt="Karakter DITO — Digital Teacher Organizer"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain animate-mascot-float"
              />
            </div>
            <div className="space-y-2">
              <div className="text-xs font-medium text-amber-300 tracking-wide">
                {activeTeacher.fullName} · {activeTeacher.school}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-balance">
                Hi, {nickname}! Welcome to DITO
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed max-w-[60ch]">
                <span className="text-white font-semibold">Digital Teacher Organizer</span> — kelola perangkat ajar{' '}
                <span className="text-white font-medium">{profile.namaSekolah || activeTeacher.school}</span>,
                susun modul ajar, cetak cover A4 siap jilid, dan analisis butir soal dalam satu ruang kerja.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('modul')}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 text-sm font-semibold rounded-xl bg-amber-400 text-[#0c1a3f] hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap flex-1 sm:flex-none"
            >
              Buat Modul Ajar
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2.5 text-sm font-medium rounded-xl border border-white/25 text-slate-100 hover:bg-red-500/20 hover:border-red-300/40 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </div>
      </section>

      {/* Summary Metrics Strip */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Total Dokumen Tersimpan</div>
          <div className="text-3xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {counts.total}
          </div>
          <div className="text-xs text-slate-500 mt-1">Riwayat lokal perangkat ini</div>
        </div>
        <div className="p-5 border-l border-slate-200 lg:border-l-0">
          <div className="text-xs font-medium text-slate-500">Perangkat CP / ATP / Prota</div>
          <div className="text-3xl font-bold text-emerald-700 font-mono tabular-nums mt-1.5">
            {counts.perangkat}
          </div>
          <div className="text-xs text-slate-500 mt-1">Tahun Ajaran {profile.tahunAjaran}</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Modul Ajar & LKPD</div>
          <div className="text-3xl font-bold text-indigo-700 font-mono tabular-nums mt-1.5">
            {counts.modul + counts.lkpd}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {counts.modul} Modul · {counts.lkpd} LKPD
          </div>
        </div>
        <div className="p-5 border-l border-slate-200 lg:border-l-0">
          <div className="text-xs font-medium text-slate-500">Paket Soal & Kisi-Kisi</div>
          <div className="text-3xl font-bold text-cyan-700 font-mono tabular-nums mt-1.5">
            {counts.soal}
          </div>
          <div className="text-xs text-slate-500 mt-1">KKTP default {profile.kktpDefault}</div>
        </div>
      </section>

      {/* Active School Profile Strip + Backup */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            {profile.logoPemda && (
              <img
                src={profile.logoPemda}
                alt="Logo Pemda"
                className="w-10 h-10 object-contain"
                referrerPolicy="no-referrer"
              />
            )}
            {profile.logoSekolah && (
              <img
                src={profile.logoSekolah}
                alt="Logo Sekolah"
                className="w-10 h-10 object-contain"
                referrerPolicy="no-referrer"
              />
            )}
            {!profile.logoPemda && !profile.logoSekolah && (
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                <Building2 className="w-5 h-5" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              {profile.namaSekolah || 'Belum ada nama sekolah'}
            </div>
            <div className="text-xs text-slate-600 truncate mt-0.5">
              {profile.namaGuru} · NPSN {profile.npsn || '-'} · {profile.kotaTtd}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Backup (.json)
          </button>
          <button
            type="button"
            onClick={() => backupRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FolderUp className="w-3.5 h-3.5" />
            Import Backup
          </button>
          <input
            ref={backupRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBackup(file).catch(() => {});
              e.target.value = '';
            }}
          />
        </div>
      </section>

      {/* Modern Colorful Icon Launcher Grid */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Menu Utama DITO</h2>
            <p className="text-xs text-slate-500 mt-0.5">Pilih ikon modul untuk mulai menyusun perangkat ajar</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickActions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`group bg-white border border-slate-200 rounded-2xl p-5 text-left ${item.hoverBorder} hover:shadow-md hover:-translate-y-0.5 transition-all duration-150 cursor-pointer flex flex-col justify-between gap-4`}
              >
                <div className="space-y-3.5">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-transform duration-150 group-hover:scale-110 ${item.iconBg}`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900 group-hover:text-[#0f1f4b]">
                      {item.title}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
                <span className={`text-xs font-semibold inline-flex items-center gap-1 ${item.ctaColor}`}>
                  Buka modul
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Saved Documents */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Dokumen Terbaru</h2>
          {documents.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('arsip')}
              className="text-xs font-medium text-[#0f1f4b] hover:underline cursor-pointer"
            >
              Lihat semua arsip ({documents.length})
            </button>
          )}
        </div>

        {recentDocs.length === 0 ? (
          <div className="px-6 py-10 flex flex-col items-center text-center gap-4">
            <div className="w-24 h-24 rounded-2xl bg-amber-50/70 border border-amber-200/80 p-2 flex items-center justify-center">
              <img
                src={MASCOT_IMAGE_URL}
                alt="DITO siap membantu"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain animate-mascot-float"
              />
            </div>
            <p className="text-sm text-slate-600 max-w-md">
              Belum ada dokumen yang disimpan. Yuk mulai menyusun Perangkat Ajar, Modul Ajar, LKPD, atau Naskah Soal bersama <span className="font-semibold text-[#0f1f4b]">DITO</span>!
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('perangkat')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] cursor-pointer"
              >
                Susun CP / ATP / Prota
              </button>
              <button
                type="button"
                onClick={() => onNavigate('soal')}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Buat Soal & Kisi-Kisi
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                  <th className="px-5 py-2.5">Judul Dokumen</th>
                  <th className="px-4 py-2.5">Kategori</th>
                  <th className="px-4 py-2.5">Kelas</th>
                  <th className="px-4 py-2.5">Terakhir Diubah</th>
                  <th className="px-5 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentDocs.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenDocument(doc)}
                        className="font-medium text-slate-900 hover:text-[#0f1f4b] text-left cursor-pointer"
                      >
                        {doc.title}
                      </button>
                      <div className="text-xs text-slate-500 mt-0.5">{doc.subtitle}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {CATEGORY_LABEL[doc.category]}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap font-mono tabular-nums">
                      Kelas {doc.kelas}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap font-mono tabular-nums">
                      {new Date(doc.updatedAt).toLocaleDateString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenDocument(doc)}
                        className="text-xs font-medium text-[#0f1f4b] hover:underline mr-3 cursor-pointer"
                      >
                        Buka
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDocument(doc.id)}
                        aria-label={`Hapus ${doc.title}`}
                        className="text-slate-400 hover:text-red-600 align-middle cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
