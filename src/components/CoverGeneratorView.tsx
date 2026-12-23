import React, { useRef, useState } from 'react';
import { Printer, Save, Check, ImagePlus, Trash2, AlertCircle } from 'lucide-react';
import type { CoverConfig, SchoolProfile } from '../types';
import { printElementDocument } from '../utils/exporters';

const THEME_PRESETS = [
  { name: 'Navy Emas', value: '#0f1f4b' },
  { name: 'Indigo Akademik', value: '#1e3a8a' },
  { name: 'Teal Modern', value: '#0f766e' },
  { name: 'Emerald Formal', value: '#064e3b' },
  { name: 'Burgundy Klasik', value: '#5c1a2a' },
  { name: 'Maroon Elegan', value: '#7f1d1d' },
  { name: 'Slate Modern', value: '#1e293b' },
];

const TEMPLATE_OPTIONS: Array<{
  id: CoverConfig['template'];
  label: string;
  desc: string;
}> = [
  { id: 'akademik', label: 'Akademik Formal', desc: 'Banner atas klasik' },
  { id: 'minimalis', label: 'Minimalis Modern', desc: 'Bersih & tipografis' },
  { id: 'elegan', label: 'Elegan Garis Emas', desc: 'Bingkai ganda formal' },
  { id: 'geometris', label: 'Geometris Dinamis', desc: 'Aksen sudut miring' },
  { id: 'editorial', label: 'Editorial Vertikal', desc: 'Pita samping kiri' },
  { id: 'nusantara', label: 'Ornamen Nusantara', desc: 'Bingkai sudut klasik' },
  { id: 'banner', label: 'Banner Foto', desc: 'Hero gambar di atas' },
  { id: 'poster', label: 'Poster Latar', desc: 'Gambar penuh + kartu' },
];

const TITLE_PRESETS = [
  'PERANGKAT AJAR BAHASA INGGRIS KELAS VII',
  'PERANGKAT AJAR BAHASA INGGRIS KELAS VIII',
  'PERANGKAT AJAR BAHASA INGGRIS KELAS IX',
  'MODUL AJAR BAHASA INGGRIS',
  'KUMPULAN ASESMEN & SOAL BAHASA INGGRIS',
  'LKPD & MATERI AJAR BAHASA INGGRIS',
];

const printColorExact: React.CSSProperties = {
  WebkitPrintColorAdjust: 'exact',
  printColorAdjust: 'exact',
};

function compressImageToDataUrl(file: File, maxDimension = 1200, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser tidak mendukung kompresi gambar.'));
          return;
        }
        // Fill white background so transparent PNGs convert cleanly to JPEG
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        try {
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        } catch {
          reject(new Error('Gagal mengompresi gambar.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(15, 31, 75, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return `rgba(15, 31, 75, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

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
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const imagePosition = config.imagePosition || 'top';
  const imageFit = config.imageFit || 'cover';
  const imageOpacity = typeof config.imageOpacity === 'number' ? config.imageOpacity : 0.22;
  const hasCustomImage = Boolean(config.customImage);

  const update = <K extends keyof CoverConfig>(key: K, value: CoverConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    if (!file.type.startsWith('image/')) {
      setUploadError('Pilih file gambar (JPG, PNG, atau WebP).');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Ukuran file maksimal 10 MB.');
      e.target.value = '';
      return;
    }
    setUploading(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      onChange({
        ...config,
        customImage: compressed,
        imagePosition: config.imagePosition || (config.template === 'poster' ? 'background' : 'top'),
        imageFit: config.imageFit || 'cover',
        imageOpacity: typeof config.imageOpacity === 'number' ? config.imageOpacity : 0.22,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal memuat gambar.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = () => {
    setUploadError('');
    onChange({
      ...config,
      customImage: undefined,
    });
  };

  const renderLogos = (sizeClass = 'w-16 h-16 sm:w-20 sm:h-20') => {
    const showPemda = config.showPemdaLogo && profile.logoPemda;
    const showSchool = config.showSchoolLogo && profile.logoSekolah;
    if (!showPemda && !showSchool) {
      return (
        <div
          className={`${sizeClass} rounded-full border-2 flex items-center justify-center font-serif font-bold text-lg bg-white/80`}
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

  // Optional background image layer shared across non-poster templates
  const renderBackgroundLayer = (overrideOpacity?: number) => {
    if (!hasCustomImage || imagePosition !== 'background') return null;
    return (
      <img
        src={config.customImage}
        alt="Latar Cover"
        className={`absolute inset-0 w-full h-full pointer-events-none select-none z-0 ${
          imageFit === 'contain' ? 'object-contain' : 'object-cover'
        }`}
        style={{ opacity: overrideOpacity ?? imageOpacity }}
      />
    );
  };

  // Optional top strip image for standard templates (banner & poster render images natively)
  const renderTopImageStrip = (heightClass = 'h-36 sm:h-44') => {
    if (!hasCustomImage || imagePosition !== 'top') return null;
    return (
      <div className={`relative w-full ${heightClass} overflow-hidden shrink-0 bg-slate-100 z-10`}>
        <img
          src={config.customImage}
          alt="Banner Cover"
          className={`w-full h-full ${imageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
        />
      </div>
    );
  };

  // Optional centered framed image for standard templates
  const renderCenterImage = (sizeClass = 'w-full max-w-sm h-40 sm:h-48') => {
    if (!hasCustomImage || imagePosition !== 'center') return null;
    return (
      <div
        className={`${sizeClass} mx-auto my-4 rounded-md overflow-hidden border-2 bg-slate-50 shadow-xs shrink-0`}
        style={{ borderColor: hexToRgba(config.themeColor, 0.25) }}
      >
        <img
          src={config.customImage}
          alt="Ilustrasi Cover"
          className={`w-full h-full ${imageFit === 'contain' ? 'object-contain' : 'object-cover'}`}
        />
      </div>
    );
  };

  const renderTemplatePreview = () => {
    switch (config.template) {
      /* 1. Akademik Formal */
      case 'akademik':
        return (
          <div className="w-full h-full flex flex-col justify-between relative bg-white overflow-hidden">
            {renderBackgroundLayer()}
            {renderTopImageStrip('h-36 sm:h-44')}
            {/* Top banner */}
            <div
              className="relative z-10 px-10 sm:px-14 pt-10 pb-8 text-center text-white"
              style={{
                backgroundColor:
                  hasCustomImage && imagePosition === 'background'
                    ? hexToRgba(config.themeColor, 0.92)
                    : config.themeColor,
                ...printColorExact,
              }}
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
            <div className="relative z-10 h-2 w-full bg-[#c59b27] shrink-0" style={printColorExact} />

            {/* Middle Crest & Metadata */}
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-10 py-8 text-center">
              {renderLogos('w-20 h-20 sm:w-24 sm:h-24')}
              {renderCenterImage('w-full max-w-sm h-36 sm:h-44')}
              <div
                className="mt-6 text-sm font-semibold tracking-[0.18em] uppercase font-sans"
                style={{ color: config.themeColor }}
              >
                Mata Pelajaran {config.mataPelajaran}
              </div>
              <div className="mt-2 text-lg sm:text-xl font-serif font-bold text-slate-900">
                {config.kelas}
              </div>
              <div className="mt-5 w-12 h-[1px] bg-slate-300" />
              <div className="mt-5 text-xs text-slate-600 font-sans">Guru Mata Pelajaran</div>
              <div className="text-base sm:text-lg font-bold text-slate-900 font-serif mt-1">
                {profile.namaGuru || 'Nama Guru'}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-700 mt-0.5">
                NIP. {profile.nipGuru || '-'}
              </div>
            </div>

            {/* Bottom Institution Footer */}
            <div
              className="relative z-10 px-10 pb-9 pt-5 text-center border-t-2 mx-12 mb-4"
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
                <div className="text-[11px] text-slate-600 mt-2 font-sans">
                  {config.catatanBawah}
                </div>
              )}
            </div>
          </div>
        );

      /* 2. Minimalis Modern */
      case 'minimalis':
        return (
          <div className="w-full h-full flex flex-col justify-between bg-white relative overflow-hidden">
            {renderBackgroundLayer()}
            <div
              className="absolute top-0 left-0 right-0 h-3 z-20"
              style={{ backgroundColor: config.themeColor, ...printColorExact }}
            />
            {renderTopImageStrip('h-44 sm:h-52 pt-3')}
            <div className="relative z-10 flex-1 flex flex-col justify-between p-10 sm:p-14">
              <div className="flex items-start justify-between gap-4 pt-1">
                <div>
                  <div
                    className="text-xs font-bold tracking-[0.18em] uppercase font-sans"
                    style={{ color: config.themeColor }}
                  >
                    {profile.namaSekolah}
                  </div>
                  <div className="text-xs text-slate-600 font-sans mt-0.5">
                    {config.faseSemester} · Tahun Ajaran {profile.tahunAjaran}
                  </div>
                </div>
                <div className="shrink-0">{renderLogos('w-12 h-12 sm:w-14 sm:h-14')}</div>
              </div>

              <div className="my-auto py-6">
                <div className="w-16 h-1 bg-[#c59b27] mb-5" style={printColorExact} />
                <div
                  className="text-sm font-semibold tracking-wider uppercase font-sans mb-3"
                  style={{ color: config.themeColor }}
                >
                  {config.mataPelajaran} · {config.kelas}
                </div>
                <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 leading-[1.12] font-sans">
                  {config.judul}
                </h2>
                <p className="text-sm sm:text-base text-slate-700 mt-5 max-w-lg leading-relaxed font-sans">
                  {config.subjudul}
                </p>
                {renderCenterImage('w-full max-w-md h-44 sm:h-52 ml-0 mt-6')}
              </div>

              <div className="pt-6 border-t border-slate-300 flex items-end justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-600 font-sans">Guru Mata Pelajaran</div>
                  <div className="text-base font-bold text-slate-900 mt-1 font-sans">
                    {profile.namaGuru}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-700">
                    NIP. {profile.nipGuru || '-'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-slate-800">{profile.kotaTtd}</div>
                  <div className="text-xs text-slate-600 font-mono tabular-nums">
                    {profile.tahunAjaran}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      /* 3. Elegan Garis Emas */
      case 'elegan':
        return (
          <div className="w-full h-full p-7 sm:p-10 bg-white flex relative overflow-hidden">
            {renderBackgroundLayer()}
            <div
              className="relative z-10 w-full h-full border-2 p-2 flex"
              style={{ borderColor: config.themeColor }}
            >
              <div className="w-full h-full border border-[#c59b27] flex flex-col justify-between items-center text-center px-8 sm:px-12 py-8 sm:py-10 overflow-hidden bg-white/75">
                {renderTopImageStrip('w-full h-32 sm:h-36 rounded-sm mb-3')}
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

                <div className="space-y-4 my-auto">
                  {renderLogos('w-18 h-18 sm:w-22 sm:h-22')}
                  <div className="flex items-center justify-center gap-3">
                    <span className="w-10 h-[1px] bg-[#c59b27]" style={printColorExact} />
                    <span
                      className="text-xs uppercase tracking-[0.2em] font-semibold font-sans"
                      style={{ color: config.themeColor }}
                    >
                      {config.faseSemester}
                    </span>
                    <span className="w-10 h-[1px] bg-[#c59b27]" style={printColorExact} />
                  </div>
                  <h2
                    className="text-2xl sm:text-4xl font-serif font-bold leading-tight uppercase"
                    style={{ color: config.themeColor }}
                  >
                    {config.judul}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700 max-w-md mx-auto leading-relaxed font-serif italic">
                    {config.subjudul}
                  </p>
                  {renderCenterImage('w-full max-w-xs h-32 sm:h-40')}
                  <div className="text-sm font-serif font-semibold text-slate-800">
                    {config.kelas} · Mata Pelajaran {config.mataPelajaran}
                  </div>
                </div>

                <div className="space-y-3 w-full">
                  <div>
                    <div className="text-xs text-slate-600 font-serif">Guru Mata Pelajaran</div>
                    <div className="text-base font-bold text-slate-900 font-serif mt-0.5">
                      {profile.namaGuru}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-700">
                      NIP. {profile.nipGuru || '-'}
                    </div>
                  </div>
                  <div className="w-24 h-[1.5px] bg-[#c59b27] mx-auto" style={printColorExact} />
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
                      <div className="text-[11px] text-slate-600 mt-1 font-sans">
                        {config.catatanBawah}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      /* 4. Geometris Dinamis */
      case 'geometris':
        return (
          <div className="w-full h-full flex flex-col justify-between relative bg-white overflow-hidden">
            {renderBackgroundLayer()}
            {/* Diagonal Top Polygon Band */}
            <div className="relative z-10 shrink-0">
              <div
                className="w-full h-56 sm:h-64 relative overflow-hidden"
                style={{
                  backgroundColor: config.themeColor,
                  clipPath: 'polygon(0 0, 100% 0, 100% 74%, 0 100%)',
                  ...printColorExact,
                }}
              >
                {hasCustomImage && imagePosition === 'top' && (
                  <img
                    src={config.customImage}
                    alt="Banner Geometris"
                    className={`absolute inset-0 w-full h-full ${
                      imageFit === 'contain' ? 'object-contain' : 'object-cover'
                    }`}
                    style={{ opacity: 0.4 }}
                  />
                )}
                <div
                  className="absolute -right-12 -top-12 w-56 h-56 rounded-full opacity-20"
                  style={{ backgroundColor: '#c59b27', ...printColorExact }}
                />
                <div className="relative z-10 px-10 sm:px-14 pt-10 text-white">
                  <div className="text-[11px] font-semibold tracking-[0.22em] uppercase text-amber-300">
                    {config.faseSemester} · Tahun Ajaran {profile.tahunAjaran}
                  </div>
                  <div className="text-lg sm:text-xl font-bold uppercase tracking-wide mt-2">
                    {profile.namaSekolah}
                  </div>
                  <div className="text-xs text-white/85 mt-1">
                    {profile.pemda} · {profile.dinas}
                  </div>
                </div>
              </div>
              <div
                className="w-2/3 h-2.5 -mt-6 ml-0 relative z-20"
                style={{
                  backgroundColor: '#c59b27',
                  transform: 'skewY(-5.5deg)',
                  ...printColorExact,
                }}
              />
            </div>

            {/* Body */}
            <div className="relative z-10 flex-1 flex flex-col justify-center px-10 sm:px-14 py-6">
              <div className="flex items-center gap-4 mb-5">
                {renderLogos('w-14 h-14 sm:w-16 sm:h-16')}
              </div>
              <div
                className="inline-block w-fit px-3 py-1 text-xs font-bold tracking-[0.16em] uppercase text-white rounded-xs mb-4"
                style={{ backgroundColor: config.themeColor, ...printColorExact }}
              >
                {config.mataPelajaran} · {config.kelas}
              </div>
              <h2
                className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.08] uppercase font-sans"
                style={{ color: config.themeColor }}
              >
                {config.judul}
              </h2>
              <p className="text-sm text-slate-700 mt-4 max-w-lg leading-relaxed">
                {config.subjudul}
              </p>
              {renderCenterImage('w-full max-w-md h-40 sm:h-44 ml-0 mt-5')}
            </div>

            {/* Footer diagonal accent */}
            <div className="relative z-10 px-10 sm:px-14 pb-9 pt-5 flex items-end justify-between gap-4 border-t-2 border-slate-200">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                  Guru Mata Pelajaran
                </div>
                <div className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
                  {profile.namaGuru || 'Nama Guru'}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-700">
                  NIP. {profile.nipGuru || '-'}
                </div>
              </div>
              <div className="text-right">
                <div
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: config.themeColor }}
                >
                  {profile.kotaTtd}
                </div>
                {config.catatanBawah && (
                  <div className="text-[11px] text-slate-600 mt-1 max-w-[200px]">
                    {config.catatanBawah}
                  </div>
                )}
              </div>
            </div>
            <div
              className="absolute bottom-0 right-0 w-40 h-20 pointer-events-none z-0"
              style={{
                backgroundColor: hexToRgba(config.themeColor, 0.12),
                clipPath: 'polygon(100% 0, 0 100%, 100% 100%)',
                ...printColorExact,
              }}
            />
          </div>
        );

      /* 5. Editorial Vertikal */
      case 'editorial':
        return (
          <div className="w-full h-full flex bg-white relative overflow-hidden">
            {renderBackgroundLayer()}
            {/* Left Vertical Spine */}
            <div
              className="relative z-10 w-16 sm:w-20 shrink-0 flex flex-col items-center justify-between py-10 text-white"
              style={{ backgroundColor: config.themeColor, ...printColorExact }}
            >
              <div className="w-2.5 h-2.5 rounded-full bg-[#c59b27]" style={printColorExact} />
              <div
                className="text-[11px] font-bold tracking-[0.28em] uppercase whitespace-nowrap text-white/90"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                {config.mataPelajaran} · TA {profile.tahunAjaran}
              </div>
              <div className="w-1 h-14 bg-[#c59b27]" style={printColorExact} />
            </div>

            {/* Right Main Editorial Area */}
            <div className="relative z-10 flex-1 flex flex-col justify-between px-9 sm:px-12 py-10">
              {renderTopImageStrip('w-full h-40 sm:h-48 rounded-xs mb-4')}
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                  <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-slate-500">
                    {profile.pemda}
                  </div>
                  <div
                    className="text-sm sm:text-base font-serif font-bold uppercase mt-0.5"
                    style={{ color: config.themeColor }}
                  >
                    {profile.namaSekolah}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">{profile.dinas}</div>
                </div>
                <div className="shrink-0">{renderLogos('w-12 h-12 sm:w-14 sm:h-14')}</div>
              </div>

              <div className="my-auto py-6">
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[#a6811d] mb-3">
                  {config.faseSemester}
                </div>
                <h2 className="text-3xl sm:text-[44px] font-serif font-bold text-slate-950 leading-[1.12]">
                  {config.judul}
                </h2>
                <div
                  className="w-20 h-1 mt-5 mb-5"
                  style={{ backgroundColor: config.themeColor, ...printColorExact }}
                />
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed max-w-md font-sans">
                  {config.subjudul}
                </p>
                {renderCenterImage('w-full max-w-md h-40 sm:h-48 ml-0 mt-5')}
                <div
                  className="mt-5 text-sm font-bold uppercase tracking-wider"
                  style={{ color: config.themeColor }}
                >
                  {config.kelas}
                </div>
              </div>

              <div className="border-t-2 pt-5 flex items-end justify-between gap-4" style={{ borderColor: config.themeColor }}>
                <div>
                  <div className="text-xs text-slate-600">Disusun Oleh:</div>
                  <div className="text-base sm:text-lg font-serif font-bold text-slate-900 mt-0.5">
                    {profile.namaGuru || 'Nama Guru'}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-700">
                    NIP. {profile.nipGuru || '-'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-slate-800">
                    Tahun Ajaran {profile.tahunAjaran}
                  </div>
                  {config.catatanBawah && (
                    <div className="text-[11px] text-slate-600 mt-0.5 max-w-[190px]">
                      {config.catatanBawah}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );

      /* 6. Ornamen Nusantara */
      case 'nusantara':
        return (
          <div className="w-full h-full p-6 sm:p-8 bg-[#fcfaf5] flex relative overflow-hidden" style={printColorExact}>
            {renderBackgroundLayer()}
            <div
              className="relative z-10 w-full h-full p-3 flex"
              style={{
                border: `4px solid ${config.themeColor}`,
              }}
            >
              {/* Corner brackets */}
              <span
                className="absolute top-1.5 left-1.5 w-7 h-7 border-t-4 border-l-4 border-[#c59b27]"
                style={printColorExact}
              />
              <span
                className="absolute top-1.5 right-1.5 w-7 h-7 border-t-4 border-r-4 border-[#c59b27]"
                style={printColorExact}
              />
              <span
                className="absolute bottom-1.5 left-1.5 w-7 h-7 border-b-4 border-l-4 border-[#c59b27]"
                style={printColorExact}
              />
              <span
                className="absolute bottom-1.5 right-1.5 w-7 h-7 border-b-4 border-r-4 border-[#c59b27]"
                style={printColorExact}
              />

              <div className="w-full h-full border border-dashed border-[#c59b27] flex flex-col justify-between items-center text-center px-8 sm:px-12 py-8 sm:py-10 bg-white/80">
                {renderTopImageStrip('w-full h-32 sm:h-36 rounded-sm mb-3')}
                <div className="space-y-1">
                  <div
                    className="text-xs font-serif font-bold tracking-[0.22em] uppercase"
                    style={{ color: config.themeColor }}
                  >
                    {profile.pemda}
                  </div>
                  <div className="text-xs font-serif tracking-[0.14em] uppercase text-slate-700">
                    {profile.dinas}
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <span className="w-12 h-[1.5px] bg-[#c59b27]" style={printColorExact} />
                    <span className="w-2.5 h-2.5 rotate-45 border border-[#c59b27] bg-[#c59b27]/25" style={printColorExact} />
                    <span className="w-12 h-[1.5px] bg-[#c59b27]" style={printColorExact} />
                  </div>
                </div>

                <div className="space-y-4 my-auto">
                  {renderLogos('w-20 h-20 sm:w-22 sm:h-22')}
                  <div
                    className="text-xs font-semibold uppercase tracking-[0.22em]"
                    style={{ color: '#a6811d' }}
                  >
                    {config.faseSemester}
                  </div>
                  <h2
                    className="text-2xl sm:text-4xl font-serif font-bold leading-tight uppercase"
                    style={{ color: config.themeColor }}
                  >
                    {config.judul}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700 max-w-md mx-auto leading-relaxed font-serif">
                    {config.subjudul}
                  </p>
                  {renderCenterImage('w-full max-w-xs h-32 sm:h-36')}
                  <div
                    className="inline-block px-5 py-1.5 border border-[#c59b27] text-xs sm:text-sm font-serif font-bold uppercase tracking-wider"
                    style={{ color: config.themeColor }}
                  >
                    {config.mataPelajaran} · {config.kelas}
                  </div>
                </div>

                <div className="space-y-3 w-full">
                  <div>
                    <div className="text-xs text-slate-600 font-serif">Guru Mata Pelajaran</div>
                    <div className="text-base sm:text-lg font-bold text-slate-900 font-serif mt-0.5">
                      {profile.namaGuru || 'Nama Guru'}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-slate-700">
                      NIP. {profile.nipGuru || '-'}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#c59b27]/60">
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
                      <div className="text-[11px] text-slate-600 mt-1">{config.catatanBawah}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      /* 7. Banner Foto */
      case 'banner':
        return (
          <div className="w-full h-full flex flex-col justify-between bg-white relative overflow-hidden">
            {renderBackgroundLayer()}
            {/* Hero Image Banner */}
            <div
              className="relative z-10 w-full h-[38%] shrink-0 overflow-hidden flex items-center justify-center"
              style={{
                background: `linear-gradient(135deg, ${config.themeColor} 0%, #1e293b 100%)`,
                ...printColorExact,
              }}
            >
              {hasCustomImage ? (
                <img
                  src={config.customImage}
                  alt="Hero Cover"
                  className={`w-full h-full ${
                    imageFit === 'contain' ? 'object-contain bg-slate-900/40' : 'object-cover'
                  }`}
                />
              ) : (
                <div className="text-center px-8 text-white/90">
                  <div className="text-xs uppercase tracking-[0.25em] text-amber-300 font-semibold">
                    {config.mataPelajaran}
                  </div>
                  <div className="text-2xl sm:text-3xl font-serif font-bold mt-2 uppercase">
                    {profile.namaSekolah}
                  </div>
                  <div className="text-[11px] text-white/75 mt-2">
                    Unggah gambar kustom untuk menampilkan foto sekolah / ilustrasi di area ini
                  </div>
                </div>
              )}
              <div
                className="absolute inset-x-0 bottom-0 h-16 pointer-events-none"
                style={{
                  background: `linear-gradient(to top, ${hexToRgba(config.themeColor, 0.72)}, transparent)`,
                  ...printColorExact,
                }}
              />
            </div>

            <div className="relative z-10 h-2.5 w-full bg-[#c59b27] shrink-0" style={printColorExact} />

            {/* Lower Content */}
            <div className="relative z-10 flex-1 flex flex-col items-center justify-between text-center px-10 sm:px-14 py-8">
              <div className="-mt-16 mb-2 p-2.5 rounded-full bg-white shadow-md border-2 border-[#c59b27]">
                {renderLogos('w-16 h-16 sm:w-20 sm:h-20')}
              </div>

              <div className="my-auto space-y-3">
                <div
                  className="text-xs font-bold tracking-[0.22em] uppercase"
                  style={{ color: config.themeColor }}
                >
                  {config.faseSemester} · {config.kelas}
                </div>
                <h2
                  className="text-2xl sm:text-4xl font-bold leading-tight uppercase font-serif"
                  style={{ color: config.themeColor }}
                >
                  {config.judul}
                </h2>
                <p className="text-xs sm:text-sm text-slate-700 max-w-md mx-auto leading-relaxed">
                  {config.subjudul}
                </p>
              </div>

              <div className="w-full pt-5 border-t border-slate-200 space-y-2">
                <div className="text-xs text-slate-600">Guru Mata Pelajaran</div>
                <div className="text-base sm:text-lg font-bold text-slate-900 font-serif">
                  {profile.namaGuru || 'Nama Guru'}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-700">
                  NIP. {profile.nipGuru || '-'}
                </div>
                <div
                  className="text-sm sm:text-base font-bold uppercase pt-2"
                  style={{ color: config.themeColor }}
                >
                  {profile.namaSekolah} · TA {profile.tahunAjaran}
                </div>
                {config.catatanBawah && (
                  <div className="text-[11px] text-slate-600">{config.catatanBawah}</div>
                )}
              </div>
            </div>
          </div>
        );

      /* 8. Poster Latar */
      case 'poster':
      default:
        return (
          <div
            className="w-full h-full relative flex items-center justify-center p-9 sm:p-12 overflow-hidden"
            style={{
              background: `linear-gradient(155deg, ${config.themeColor} 0%, #0f172a 100%)`,
              ...printColorExact,
            }}
          >
            {hasCustomImage && (
              <img
                src={config.customImage}
                alt="Latar Poster"
                className={`absolute inset-0 w-full h-full pointer-events-none select-none ${
                  imageFit === 'contain' ? 'object-contain' : 'object-cover'
                }`}
                style={{ opacity: Math.min(1, Math.max(0.25, imageOpacity + 0.5)) }}
              />
            )}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundColor: hexToRgba(config.themeColor, hasCustomImage ? 0.35 : 0.1),
                ...printColorExact,
              }}
            />

            {/* Frosted White Inner Poster Card */}
            <div className="relative z-10 w-full h-full bg-white/93 rounded-md shadow-xl border-2 border-[#c59b27] flex flex-col justify-between items-center text-center px-8 sm:px-12 py-10">
              <div className="space-y-1">
                <div
                  className="text-xs font-bold tracking-[0.22em] uppercase"
                  style={{ color: config.themeColor }}
                >
                  {profile.pemda}
                </div>
                <div className="text-xs uppercase tracking-[0.14em] text-slate-600">
                  {profile.dinas}
                </div>
              </div>

              <div className="space-y-5 my-auto">
                {renderLogos('w-20 h-20 sm:w-24 sm:h-24')}
                <div
                  className="inline-block px-4 py-1 text-xs font-bold uppercase tracking-[0.18em] text-white rounded-xs"
                  style={{ backgroundColor: config.themeColor, ...printColorExact }}
                >
                  {config.faseSemester}
                </div>
                <h2
                  className="text-2xl sm:text-4xl font-serif font-bold leading-tight uppercase"
                  style={{ color: config.themeColor }}
                >
                  {config.judul}
                </h2>
                <p className="text-xs sm:text-sm text-slate-700 max-w-md mx-auto leading-relaxed">
                  {config.subjudul}
                </p>
                <div className="text-sm font-bold text-slate-900">
                  {config.mataPelajaran} · {config.kelas}
                </div>
              </div>

              <div className="w-full pt-5 border-t border-[#c59b27]/70 space-y-1.5">
                <div className="text-xs text-slate-600">Guru Mata Pelajaran</div>
                <div className="text-base sm:text-lg font-bold font-serif text-slate-900">
                  {profile.namaGuru || 'Nama Guru'}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-700">
                  NIP. {profile.nipGuru || '-'}
                </div>
                <div
                  className="text-base font-bold uppercase font-serif pt-2"
                  style={{ color: config.themeColor }}
                >
                  {profile.namaSekolah}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-700">
                  TAHUN AJARAN {profile.tahunAjaran}
                </div>
                {config.catatanBawah && (
                  <div className="text-[11px] text-slate-600">{config.catatanBawah}</div>
                )}
              </div>
            </div>
          </div>
        );
    }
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
              Pilih 8 desain siap cetak, unggah gambar kustom, dan identitas guru/sekolah otomatis terisi.
            </p>
          </div>
        ) : (
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Generator Cover Perangkat Ajar (A4)
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Pilih 8 desain siap cetak, unggah gambar kustom, dan identitas guru/sekolah otomatis terisi.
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
            <span className="text-xs font-semibold text-slate-800 block mb-2">
              Template Desain ({TEMPLATE_OPTIONS.length} Pilihan)
            </span>
            <div className="grid grid-cols-2 gap-2">
              {TEMPLATE_OPTIONS.map((tpl) => {
                const active = config.template === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => update('template', tpl.id)}
                    className={`py-2 px-2.5 text-left rounded-md border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-semibold leading-tight">{tpl.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 leading-tight ${
                        active ? 'text-white/80' : 'text-slate-500'
                      }`}
                    >
                      {tpl.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Image Upload Section */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800">Gambar Kustom Cover</span>
              <span className="text-[10px] text-slate-500">Opsional (JPG/PNG)</span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-dashed border-slate-400 bg-slate-50 text-slate-800 hover:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#0f1f4b]" />
                {uploading ? 'Memproses...' : hasCustomImage ? 'Ganti Gambar' : 'Upload Gambar'}
              </button>
              {hasCustomImage && (
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded-md border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              )}
            </div>

            {uploadError && (
              <div className="flex items-start gap-1.5 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            {hasCustomImage && (
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-md p-3">
                <div className="flex items-center gap-3">
                  <img
                    src={config.customImage}
                    alt="Pratinjau Gambar Cover"
                    className="w-16 h-12 rounded object-cover border border-slate-300 bg-white shrink-0"
                  />
                  <div className="text-[11px] text-slate-600 leading-snug">
                    Gambar siap dipakai &amp; otomatis dikompresi agar cepat disimpan ke perangkat maupun cloud.
                  </div>
                </div>

                {config.template !== 'banner' && config.template !== 'poster' && (
                  <div>
                    <span className="text-[11px] font-medium text-slate-700 block mb-1.5">
                      Posisi Gambar
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'top', label: 'Banner Atas' },
                          { id: 'center', label: 'Tengah' },
                          { id: 'background', label: 'Latar' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => update('imagePosition', opt.id)}
                          className={`py-1.5 px-1.5 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                            imagePosition === opt.id
                              ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <span className="text-[11px] font-medium text-slate-700 block mb-1.5">
                    Tampilan Gambar
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'cover', label: 'Penuh (Cover)' },
                        { id: 'contain', label: 'Utuh (Contain)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update('imageFit', opt.id)}
                        className={`py-1.5 px-2 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                          imageFit === opt.id
                            ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(imagePosition === 'background' || config.template === 'poster') && (
                  <label className="block">
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-700 mb-1">
                      <span>Transparansi Latar</span>
                      <span className="font-mono tabular-nums">{Math.round(imageOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.6}
                      step={0.05}
                      value={imageOpacity}
                      onChange={(e) => update('imageOpacity', parseFloat(e.target.value))}
                      className="w-full accent-[#0f1f4b] cursor-pointer"
                    />
                  </label>
                )}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200">
            <span className="text-xs font-semibold text-slate-800 block mb-2">Warna Tema</span>
            <div className="flex flex-wrap items-center gap-2">
              {THEME_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  title={preset.name}
                  onClick={() => update('themeColor', preset.value)}
                  className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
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
                className="w-7 h-7 rounded cursor-pointer border border-slate-300"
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
          <div className="a4-cover-sheet">{renderTemplatePreview()}</div>
        </section>
      </div>
    </div>
  );
}
