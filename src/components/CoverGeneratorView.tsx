import React, { useState } from 'react';
import { Printer, Save, Check } from 'lucide-react';
import type { CoverConfig, SchoolProfile } from '../types';
import { printElementDocument } from '../utils/exporters';

const THEME_PRESETS = [
  { name: 'Navy Emas', value: '#0f1f4b' },
  { name: 'Indigo Akademik', value: '#1e3a8a' },
  { name: 'Emerald Formal', value: '#064e3b' },
  { name: 'Burgundy Klasik', value: '#5c1a2a' },
  { name: 'Slate Modern', value: '#1e293b' },
];

const TITLE_PRESETS = [
  'PERANGKAT AJAR BAHASA INGGRIS KELAS VII',
  'PERANGKAT AJAR BAHASA INGGRIS KELAS VIII',
  'PERANGKAT AJAR BAHASA INGGRIS KELAS IX',
  'MODUL AJAR BAHASA INGGRIS',
  'KUMPULAN ASESMEN & SOAL BAHASA INGGRIS',
  'LKPD & MATERI AJAR BAHASA INGGRIS',
];

interface CoverGeneratorViewProps {
  profile: SchoolProfile;
  config: CoverConfig;
  onChange: (next: CoverConfig) => void;
  onForceSave?: () => void;
  embedded?: boolean;
}

export function CoverGeneratorView({
  profile,
  config,
  onChange,
  onForceSave,
  embedded = false,
}: CoverGeneratorViewProps) {
  const [savedNotice, setSavedNotice] = useState(false);

  const update = <K extends keyof CoverConfig>(key: K, value: CoverConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  const renderLogos = (sizeClass = 'w-16 h-16 sm:w-20 sm:h-20') => {
    const showPemda = config.showPemdaLogo && profile.logoPemda;
    const showSchool = config.showSchoolLogo && profile.logoSekolah;
    if (!showPemda && !showSchool) {
      return (
        <div
          className={`${sizeClass} rounded-full border-2 flex items-center justify-center font-serif font-bold text-lg`}
          style={{ borderColor: '#c59b27', color: config.themeColor }}
        >
          EP
        </div>
      );
    }
    return (
      <div className="flex items-center justify-center gap-6">
        {showPemda && (
          <img
            src={profile.logoPemda}
            alt="Logo Pemda"
            className={`${sizeClass} object-contain`}
            referrerPolicy="no-referrer"
          />
        )}
        {showSchool && (
          <img
            src={profile.logoSekolah}
            alt="Logo Sekolah"
            className={`${sizeClass} object-contain`}
            referrerPolicy="no-referrer"
          />
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        {embedded ? (
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Cover Perangkat Ajar (A4)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Desain sampul otomatis menarik logo, nama sekolah, nama guru, NIP, dan tahun ajaran dari Profil Sekolah.
            </p>
          </div>
        ) : (
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Generator Cover Perangkat Ajar (A4)
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Desain sampul otomatis menarik logo, nama sekolah, nama guru, NIP, dan tahun ajaran dari Profil Sekolah.
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onForceSave && (
            <button
              type="button"
              onClick={() => {
                onForceSave();
                setSavedNotice(true);
                window.setTimeout(() => setSavedNotice(false), 2200);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              {savedNotice ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Save className="w-3.5 h-3.5" />}
              {savedNotice ? 'Cover Tersimpan' : 'Simpan Cover'}
            </button>
          )}
          <button
            type="button"
            onClick={() => printElementDocument(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#0f1f4b] text-white hover:bg-[#19306e] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-amber-300" />
            Cetak / Unduh PDF A4
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Controls Panel */}
        <section className="no-print xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          <div>
            <span className="text-xs font-semibold text-slate-800 block mb-2">Template Desain</span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'minimalis', label: 'Minimalis' },
                { id: 'akademik', label: 'Akademik' },
                { id: 'elegan', label: 'Elegan Garis' },
              ].map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => update('template', tpl.id as CoverConfig['template'])}
                  className={`py-2 px-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                    config.template === tpl.id
                      ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-xs font-semibold text-slate-800 block mb-2">Warna Tema</span>
            <div className="flex flex-wrap items-center gap-2.5">
              {THEME_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  title={preset.name}
                  onClick={() => update('themeColor', preset.value)}
                  className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                    config.themeColor === preset.value
                      ? 'border-amber-400 scale-110 ring-2 ring-amber-200'
                      : 'border-white shadow-sm'
                  }`}
                  style={{ backgroundColor: preset.value }}
                />
              ))}
              <input
                type="color"
                aria-label="Warna tema kustom"
                value={config.themeColor}
                onChange={(e) => update('themeColor', e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border border-slate-300"
              />
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Pilihan Cepat Judul Cover</span>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) update('judul', e.target.value);
              }}
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20"
            >
              <option value="">-- Pilih template judul --</option>
              {TITLE_PRESETS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Judul Utama Cover</span>
            <textarea
              rows={2}
              value={config.judul}
              onChange={(e) => update('judul', e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Subjudul / Isi Dokumen</span>
            <textarea
              rows={2}
              value={config.subjudul}
              onChange={(e) => update('subjudul', e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Kelas</span>
              <select
                value={config.kelas}
                onChange={(e) => update('kelas', e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="Kelas VII (Tujuh)">Kelas VII (Tujuh)</option>
                <option value="Kelas VIII (Delapan)">Kelas VIII (Delapan)</option>
                <option value="Kelas IX (Sembilan)">Kelas IX (Sembilan)</option>
                <option value="Kelas VII, VIII & IX">Kelas VII, VIII & IX</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">Fase / Semester</span>
              <input
                type="text"
                value={config.faseSemester}
                onChange={(e) => update('faseSemester', e.target.value)}
                className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">Catatan Bawah</span>
            <input
              type="text"
              value={config.catatanBawah}
              onChange={(e) => update('catatanBawah', e.target.value)}
              className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </label>

          <div className="space-y-2 pt-2 border-t border-slate-200">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.showPemdaLogo}
                onChange={(e) => update('showPemdaLogo', e.target.checked)}
              />
              Tampilkan Logo Pemda di cover
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.showSchoolLogo}
                onChange={(e) => update('showSchoolLogo', e.target.checked)}
              />
              Tampilkan Logo Sekolah di cover
            </label>
          </div>
        </section>

        {/* Live A4 Cover Preview */}
        <section className="xl:col-span-8 print-container">
          <div className="a4-cover-sheet">
            {/* Template 1: Akademik Formal */}
            {config.template === 'akademik' && (
              <div className="w-full h-full flex flex-col justify-between relative bg-white">
                {/* Top banner */}
                <div
                  className="px-10 sm:px-14 pt-12 pb-8 text-center text-white"
                  style={{ backgroundColor: config.themeColor }}
                >
                  <div className="text-xs tracking-[0.2em] uppercase text-amber-300 font-medium">
                    Kurikulum Merdeka · {config.faseSemester}
                  </div>
                  <div className="w-20 h-[2px] bg-amber-300 mx-auto my-4" />
                  <h2 className="text-2xl sm:text-4xl font-serif font-bold leading-tight tracking-tight uppercase">
                    {config.judul}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/85 max-w-md mx-auto mt-4 leading-relaxed font-sans">
                    {config.subjudul}
                  </p>
                </div>

                {/* Gold divider stripe */}
                <div className="h-2 w-full bg-[#c59b27]" />

                {/* Middle Crest & Metadata */}
                <div className="flex-1 flex flex-col items-center justify-center px-10 py-10 text-center">
                  {renderLogos('w-20 h-20 sm:w-24 sm:h-24')}
                  <div
                    className="mt-8 text-sm font-semibold tracking-[0.18em] uppercase font-sans"
                    style={{ color: config.themeColor }}
                  >
                    Mata Pelajaran {config.mataPelajaran}
                  </div>
                  <div className="mt-2 text-lg sm:text-xl font-serif font-bold text-slate-900">
                    {config.kelas}
                  </div>
                  <div className="mt-6 w-12 h-[1px] bg-slate-300" />
                  <div className="mt-6 text-xs text-slate-500 font-sans">Guru Mata Pelajaran</div>
                  <div className="text-base sm:text-lg font-bold text-slate-900 font-serif mt-1">
                    {profile.namaGuru || 'Nama Guru'}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                    NIP. {profile.nipGuru || '-'}
                  </div>
                </div>

                {/* Bottom Institution Footer */}
                <div
                  className="px-10 pb-10 pt-6 text-center border-t-2 mx-12 mb-4"
                  style={{ borderColor: config.themeColor }}
                >
                  <div
                    className="text-sm sm:text-base font-bold tracking-wide uppercase font-serif"
                    style={{ color: config.themeColor }}
                  >
                    {profile.pemda} · {profile.dinas}
                  </div>
                  <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1 uppercase font-serif">
                    {profile.namaSekolah}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-700 mt-1 font-medium">
                    TAHUN AJARAN {profile.tahunAjaran}
                  </div>
                  {config.catatanBawah && (
                    <div className="text-[11px] text-slate-500 mt-2 font-sans">
                      {config.catatanBawah}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Template 2: Minimalis Modern */}
            {config.template === 'minimalis' && (
              <div className="w-full h-full flex flex-col justify-between p-12 sm:p-16 bg-white relative">
                <div
                  className="absolute top-0 left-0 right-0 h-3"
                  style={{ backgroundColor: config.themeColor }}
                />
                <div className="flex items-start justify-between gap-4 pt-2">
                  <div>
                    <div
                      className="text-xs font-bold tracking-[0.18em] uppercase font-sans"
                      style={{ color: config.themeColor }}
                    >
                      {profile.namaSekolah}
                    </div>
                    <div className="text-xs text-slate-500 font-sans mt-0.5">
                      {config.faseSemester} · Tahun Ajaran {profile.tahunAjaran}
                    </div>
                  </div>
                  <div className="shrink-0">{renderLogos('w-12 h-12 sm:w-14 sm:h-14')}</div>
                </div>

                <div className="my-auto py-8">
                  <div className="w-16 h-1 bg-[#c59b27] mb-6" />
                  <div
                    className="text-sm font-semibold tracking-wider uppercase font-sans mb-3"
                    style={{ color: config.themeColor }}
                  >
                    {config.mataPelajaran} · {config.kelas}
                  </div>
                  <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 leading-[1.12] font-sans">
                    {config.judul}
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 mt-6 max-w-lg leading-relaxed font-sans">
                    {config.subjudul}
                  </p>
                </div>

                <div className="pt-8 border-t border-slate-200 flex items-end justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-500 font-sans">Guru Mata Pelajaran</div>
                    <div className="text-base font-bold text-slate-900 mt-1 font-sans">
                      {profile.namaGuru}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-600">
                      NIP. {profile.nipGuru || '-'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-semibold text-slate-800">{profile.kotaTtd}</div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {profile.tahunAjaran}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Template 3: Elegan Garis */}
            {config.template === 'elegan' && (
              <div className="w-full h-full p-7 sm:p-10 bg-white flex">
                <div
                  className="w-full h-full border-2 p-2 flex"
                  style={{ borderColor: config.themeColor }}
                >
                  <div className="w-full h-full border border-[#c59b27] flex flex-col justify-between items-center text-center px-8 sm:px-14 py-10 sm:py-12">
                    <div className="space-y-1">
                      <div
                        className="text-xs tracking-[0.2em] uppercase font-sans font-semibold"
                        style={{ color: config.themeColor }}
                      >
                        {profile.pemda}
                      </div>
                      <div className="text-xs tracking-[0.15em] uppercase text-slate-600 font-sans">
                        {profile.dinas}
                      </div>
                    </div>

                    <div className="space-y-6 my-auto">
                      {renderLogos('w-20 h-20 sm:w-24 sm:h-24')}
                      <div className="flex items-center justify-center gap-3">
                        <span className="w-10 h-[1px] bg-[#c59b27]" />
                        <span
                          className="text-xs uppercase tracking-[0.2em] font-semibold font-sans"
                          style={{ color: config.themeColor }}
                        >
                          {config.faseSemester}
                        </span>
                        <span className="w-10 h-[1px] bg-[#c59b27]" />
                      </div>
                      <h2
                        className="text-2xl sm:text-4xl font-serif font-bold leading-tight uppercase"
                        style={{ color: config.themeColor }}
                      >
                        {config.judul}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed font-serif italic">
                        {config.subjudul}
                      </p>
                      <div className="text-sm font-serif font-semibold text-slate-800">
                        {config.kelas} · Mata Pelajaran {config.mataPelajaran}
                      </div>
                    </div>

                    <div className="space-y-4 w-full">
                      <div>
                        <div className="text-xs text-slate-500 font-serif">Guru Mata Pelajaran</div>
                        <div className="text-base font-bold text-slate-900 font-serif mt-0.5">
                          {profile.namaGuru}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-600">
                          NIP. {profile.nipGuru || '-'}
                        </div>
                      </div>
                      <div className="w-24 h-[1.5px] bg-[#c59b27] mx-auto" />
                      <div>
                        <div
                          className="text-base sm:text-lg font-bold uppercase font-serif"
                          style={{ color: config.themeColor }}
                        >
                          {profile.namaSekolah}
                        </div>
                        <div className="text-xs font-mono tabular-nums text-slate-700 mt-0.5">
                          TAHUN AJARAN {profile.tahunAjaran}
                        </div>
                        {config.catatanBawah && (
                          <div className="text-[11px] text-slate-500 mt-1 font-sans">
                            {config.catatanBawah}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
