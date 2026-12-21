import React from 'react';
import type { SchoolProfile } from '../types';

export function PlaceholderCrest({ label }: { label: string }) {
  return (
    <div className="w-16 h-16 sm:w-[74px] sm:h-[74px] rounded border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-center p-1 text-slate-400">
      <svg className="w-6 h-6 mb-0.5 opacity-60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
      <span className="text-[9px] leading-tight font-sans">{label}</span>
    </div>
  );
}

export function Letterhead({
  profile,
  hidePlaceholdersInPrint = true,
}: {
  profile: SchoolProfile;
  hidePlaceholdersInPrint?: boolean;
}) {
  return (
    <div className="kop-border-double pb-3 mb-5 font-serif text-slate-900">
      <div className="flex items-center justify-between gap-3 sm:gap-5">
        <div className="w-[74px] sm:w-[86px] shrink-0 flex items-center justify-start">
          {profile.logoPemda ? (
            <img
              src={profile.logoPemda}
              alt="Logo Pemerintah Daerah"
              className="w-16 h-16 sm:w-[74px] sm:h-[74px] object-contain"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className={hidePlaceholdersInPrint ? 'no-print' : ''}>
              <PlaceholderCrest label="Logo Pemda" />
            </div>
          )}
        </div>

        <div className="flex-1 text-center leading-snug min-w-0">
          <div className="text-xs sm:text-[13px] font-semibold tracking-wide text-slate-900 uppercase">
            {profile.pemda || 'PEMERINTAH KABUPATEN/KOTA'}
          </div>
          <div className="text-xs sm:text-[13px] font-semibold tracking-wide text-slate-900 uppercase">
            {profile.dinas || 'DINAS PENDIDIKAN'}
          </div>
          <div className="text-base sm:text-xl font-bold tracking-tight text-slate-950 my-0.5 uppercase">
            {profile.namaSekolah || 'NAMA SEKOLAH MENENGAH PERTAMA'}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-700 font-sans">
            NPSN: <span className="font-mono tabular-nums">{profile.npsn || '-'}</span>
            {profile.alamat ? ` · ${profile.alamat}` : ''}
          </div>
          <div className="text-[10px] sm:text-[11px] text-slate-700 font-sans">
            {profile.telepon ? `Telp. ${profile.telepon}` : ''}
            {profile.telepon && profile.emailWeb ? ' · ' : ''}
            {profile.emailWeb || ''}
          </div>
        </div>

        <div className="w-[74px] sm:w-[86px] shrink-0 flex items-center justify-end">
          {profile.logoSekolah ? (
            <img
              src={profile.logoSekolah}
              alt="Logo Sekolah"
              className="w-16 h-16 sm:w-[74px] sm:h-[74px] object-contain"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className={hidePlaceholdersInPrint ? 'no-print' : ''}>
              <PlaceholderCrest label="Logo Sekolah" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function SignatureBlock({ profile }: { profile: SchoolProfile }) {
  return (
    <div className="mt-10 pt-2 grid grid-cols-2 gap-8 font-serif text-[13px] text-slate-900 print-avoid-break">
      <div>
        <div>Mengetahui,</div>
        <div>Kepala {profile.namaSekolah || 'Sekolah'}</div>
        <div className="h-16" />
        <div className="font-bold underline">{profile.namaKepsek || '..............................'}</div>
        <div className="font-mono text-xs tabular-nums mt-0.5">NIP. {profile.nipKepsek || '-'}</div>
      </div>
      <div className="pl-4 sm:pl-12">
        <div>
          {profile.kotaTtd || 'Kota'}, {profile.tanggalTtd || ''}
        </div>
        <div>Guru Mata Pelajaran Bahasa Inggris</div>
        <div className="h-16" />
        <div className="font-bold underline">{profile.namaGuru || '..............................'}</div>
        <div className="font-mono text-xs tabular-nums mt-0.5">NIP/NUPTK. {profile.nipGuru || '-'}</div>
      </div>
    </div>
  );
}
