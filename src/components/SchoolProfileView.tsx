import React, { useRef, useState } from 'react';
import { Upload, Trash2, Download, FolderUp, CheckCircle2, AlertCircle, Save } from 'lucide-react';
import type { SchoolProfile } from '../types';
import { compressImageToBase64 } from '../utils/storage';
import { Letterhead } from './Letterhead';

interface SchoolProfileViewProps {
  profile: SchoolProfile;
  onChange: (next: SchoolProfile) => void;
  onForceSave?: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  onResetProfile: () => void;
}

export function SchoolProfileView({
  profile,
  onChange,
  onForceSave,
  onExportBackup,
  onImportBackup,
  onResetProfile,
}: SchoolProfileViewProps) {
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const pemdaInputRef = useRef<HTMLInputElement>(null);
  const sekolahInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const updateField = <K extends keyof SchoolProfile>(key: K, value: SchoolProfile[K]) => {
    onChange({ ...profile, [key]: value });
  };

  const handleLogoUpload = async (key: 'logoPemda' | 'logoSekolah', file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'err', text: 'Mohon pilih file gambar (PNG, JPG, WebP, atau SVG).' });
      return;
    }
    try {
      const dataUrl = await compressImageToBase64(file, 260);
      updateField(key, dataUrl);
      setNotice({
        type: 'ok',
        text: key === 'logoPemda' ? 'Logo Pemda berhasil disimpan.' : 'Logo Sekolah berhasil disimpan.',
      });
      setTimeout(() => setNotice(null), 2600);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memproses gambar logo.',
      });
    }
  };

  const handleImport = async (file?: File) => {
    if (!file) return;
    try {
      await onImportBackup(file);
      setNotice({ type: 'ok', text: 'Backup profil dan dokumen berhasil dipulihkan.' });
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'File backup JSON tidak valid.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Profil Sekolah & Kop Surat Mandiri
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Seluruh identitas dan logo tersimpan otomatis di perangkat ini untuk dipakai di cover, perangkat ajar, modul, LKPD, dan naskah soal.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onForceSave && (
            <button
              type="button"
              onClick={() => {
                onForceSave();
                setNotice({ type: 'ok', text: 'Profil sekolah & kop surat berhasil disimpan.' });
                setTimeout(() => setNotice(null), 2600);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Profil
            </button>
          )}
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Backup (.json)
          </button>
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <FolderUp className="w-3.5 h-3.5" />
            Import Backup
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              handleImport(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 px-4 py-2.5 rounded-md border text-sm ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Live Official Kop Surat Preview */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Pratinjau Langsung Kop Surat Resmi
          </h2>
          <span className="text-xs text-slate-500">Tersimpan otomatis di localStorage</span>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-md p-4 sm:p-6 overflow-x-auto">
          <div className="min-w-[540px] max-w-[210mm] mx-auto bg-white p-6 border border-slate-200 shadow-xs">
            <Letterhead profile={profile} hidePlaceholdersInPrint={false} />
            <div className="text-center text-xs font-sans text-slate-400 py-2">
              Area isi dokumen (Perangkat Ajar, Modul Ajar, LKPD, Naskah Soal)
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Form Inputs */}
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Identitas Pemerintah & Sekolah
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Nama Pemerintah Daerah</span>
                <input
                  type="text"
                  value={profile.pemda}
                  onChange={(e) => updateField('pemda', e.target.value)}
                  placeholder="PEMERINTAH KABUPATEN JEMBER"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Nama Dinas / Instansi</span>
                <input
                  type="text"
                  value={profile.dinas}
                  onChange={(e) => updateField('dinas', e.target.value)}
                  placeholder="DINAS PENDIDIKAN"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Nama Sekolah</span>
                <input
                  type="text"
                  value={profile.namaSekolah}
                  onChange={(e) => updateField('namaSekolah', e.target.value)}
                  placeholder="SMP NEGERI 1 JEMBER"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">NPSN</span>
                <input
                  type="text"
                  value={profile.npsn}
                  onChange={(e) => updateField('npsn', e.target.value)}
                  placeholder="20523841"
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700">Alamat Lengkap Sekolah</span>
                <input
                  type="text"
                  value={profile.alamat}
                  onChange={(e) => updateField('alamat', e.target.value)}
                  placeholder="Jl. Dewi Sartika No. 17..."
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Telepon Sekolah</span>
                <input
                  type="text"
                  value={profile.telepon}
                  onChange={(e) => updateField('telepon', e.target.value)}
                  placeholder="(0331) 485672"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Email / Website Sekolah</span>
                <input
                  type="text"
                  value={profile.emailWeb}
                  onChange={(e) => updateField('emailWeb', e.target.value)}
                  placeholder="sekolah@gmail.com | www.sekolah.sch.id"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900 mb-3">
              Identitas Guru, Kepala Sekolah & Pengesahan
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Nama Guru Bahasa Inggris</span>
                <input
                  type="text"
                  value={profile.namaGuru}
                  onChange={(e) => updateField('namaGuru', e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">NIP / NUPTK Guru</span>
                <input
                  type="text"
                  value={profile.nipGuru}
                  onChange={(e) => updateField('nipGuru', e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Nama Kepala Sekolah</span>
                <input
                  type="text"
                  value={profile.namaKepsek}
                  onChange={(e) => updateField('namaKepsek', e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">NIP Kepala Sekolah</span>
                <input
                  type="text"
                  value={profile.nipKepsek}
                  onChange={(e) => updateField('nipKepsek', e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Tahun Ajaran</span>
                <input
                  type="text"
                  value={profile.tahunAjaran}
                  onChange={(e) => updateField('tahunAjaran', e.target.value)}
                  placeholder="2026/2027"
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Batas Nilai KKTP Default</span>
                <input
                  type="number"
                  min={50}
                  max={95}
                  value={profile.kktpDefault}
                  onChange={(e) => updateField('kktpDefault', Number(e.target.value) || 75)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Kota Tanda Tangan</span>
                <input
                  type="text"
                  value={profile.kotaTtd}
                  onChange={(e) => updateField('kotaTtd', e.target.value)}
                  placeholder="Jember"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700">Tanggal Tanda Tangan</span>
                <input
                  type="text"
                  value={profile.tanggalTtd}
                  onChange={(e) => updateField('tanggalTtd', e.target.value)}
                  placeholder="13 Juli 2026"
                  className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={onResetProfile}
              className="text-xs font-medium text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
            >
              Kembalikan ke contoh profil awal
            </button>
          </div>
        </section>

        {/* Dual Logo Uploads */}
        <section className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6 space-y-6 h-fit">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Logo Kop Surat (Base64 Lokal)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Logo dikompresi otomatis (maks. 260px PNG transparan) agar proporsional dan hemat ruang penyimpanan.
            </p>
          </div>

          {/* Left Logo: Pemda */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Logo Kabupaten / Pemda (Kiri)
              </span>
              {profile.logoPemda && (
                <button
                  type="button"
                  onClick={() => updateField('logoPemda', '')}
                  className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-800 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              )}
            </div>
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 p-1.5">
                {profile.logoPemda ? (
                  <img
                    src={profile.logoPemda}
                    alt="Logo Pemda"
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="text-[10px] text-slate-400 text-center">Belum ada</span>
                )}
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => pemdaInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Logo Pemda
                </button>
                <p className="text-[11px] text-slate-500 mt-1.5">Format PNG transparan disarankan.</p>
              </div>
              <input
                ref={pemdaInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleLogoUpload('logoPemda', e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Right Logo: Sekolah */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Logo Sekolah (Kanan)
              </span>
              {profile.logoSekolah && (
                <button
                  type="button"
                  onClick={() => updateField('logoSekolah', '')}
                  className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-800 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Hapus
                </button>
              )}
            </div>
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-md border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 p-1.5">
                {profile.logoSekolah ? (
                  <img
                    src={profile.logoSekolah}
                    alt="Logo Sekolah"
                    className="w-full h-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="text-[10px] text-slate-400 text-center">Belum ada</span>
                )}
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => sekolahInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Logo Sekolah
                </button>
                <p className="text-[11px] text-slate-500 mt-1.5">Otomatis dipakai pada Cover & Kop.</p>
              </div>
              <input
                ref={sekolahInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleLogoUpload('logoSekolah', e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
