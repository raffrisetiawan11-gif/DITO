import React, { useState } from 'react';
import {
  AlertCircle,
  ShieldCheck,
  Loader2,
  UserCheck,
  CloudCheck,
} from 'lucide-react';
import {
  MASCOT_IMAGE_URL,
  type TeacherAccount,
} from '../utils/teachersData';
import { unlockSpeech } from '../utils/speech';
import {
  checkIsFirebaseAdmin,
  formatFriendlyAuthError,
  signInWithGooglePopup,
  signOutFirebase,
} from '../lib/firebase';
import { findLinkedTeacherForUser } from '../utils/cloudStore';

interface LoginViewProps {
  onCloudTeacherLogin: (uid: string, teacher: TeacherAccount) => void;
  onCloudAdminLogin: (uid: string, email: string, displayName: string) => void;
}

function GoogleMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginView({
  onCloudTeacherLogin,
  onCloudAdminLogin,
}: LoginViewProps) {
  const [accountTab, setAccountTab] = useState<'teacher' | 'admin'>('teacher');
  const [error, setError] = useState('');
  const [adminError, setAdminError] = useState('');
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const handleGoogleTeacherLogin = async () => {
    unlockSpeech();
    setError('');
    setGoogleSubmitting(true);
    try {
      const cred = await signInWithGooglePopup();
      const user = cred.user;
      if (!user.emailVerified) {
        await signOutFirebase();
        throw new Error('Email Google Anda belum terverifikasi.');
      }
      const linked = await findLinkedTeacherForUser(user.uid, user.email || '');
      if (linked && !linked.isActive) {
        await signOutFirebase();
        throw new Error('Akun guru ini sedang dinonaktifkan oleh admin.');
      }
      const account: TeacherAccount = linked || {
        id: `user_${user.uid}`,
        username: (user.email || 'guru')
          .split('@')[0]
          .toLowerCase()
          .replace(/[^a-z0-9._-]/g, '_')
          .slice(0, 40),
        fullName: user.displayName || user.email || 'Guru Bahasa Inggris',
        nickname: (user.displayName || '').split(' ')[0] || 'Teacher',
        school: 'SMP Bahasa Inggris',
        googleEmail: (user.email || '').toLowerCase(),
        ownerUid: user.uid,
        isActive: true,
      };
      onCloudTeacherLogin(user.uid, account);
    } catch (err) {
      setError(formatFriendlyAuthError(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    unlockSpeech();
    setAdminError('');
    setGoogleSubmitting(true);
    try {
      const cred = await signInWithGooglePopup();
      const user = cred.user;
      if (!user.emailVerified) {
        await signOutFirebase();
        throw new Error('Email Google Anda belum terverifikasi.');
      }
      const allowed = await checkIsFirebaseAdmin();
      if (!allowed) {
        await signOutFirebase();
        throw new Error('Akun Google ini bukan Admin DITO. Gunakan email Admin yang terdaftar.');
      }
      onCloudAdminLogin(user.uid, user.email || '', user.displayName || 'Administrator DITO');
    } catch (err) {
      setAdminError(formatFriendlyAuthError(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Brand & Mascot Panel */}
        <div className="md:col-span-5 bg-[#0c1a3f] text-white p-7 sm:p-8 flex flex-col justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white p-0.5 ring-2 ring-amber-300/60 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={MASCOT_IMAGE_URL}
                alt="DITO"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <div className="text-lg font-extrabold tracking-tight text-white leading-tight">DITO</div>
              <div className="text-[11px] text-amber-200/90 leading-tight">Digital Teacher Organizer</div>
            </div>
          </div>

          <div className="flex flex-col items-center text-center space-y-4 my-2">
            <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-2xl bg-white p-2 shadow-md border-2 border-amber-300/70 flex items-center justify-center overflow-hidden">
              <img
                src={MASCOT_IMAGE_URL}
                alt="Karakter DITO — Digital Teacher Organizer"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain animate-mascot-float"
              />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white leading-snug">
                Digital Teacher Organizer
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed max-w-xs">
                Masuk dengan akun Google untuk menyusun perangkat ajar, modul pembelajaran, materi &amp; LKPD, naskah soal, serta mengelola data guru MGMP.
              </p>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 text-center md:text-left border-t border-white/10 pt-3">
            Kurikulum Merdeka · Tersinkron Otomatis ke Cloud
          </div>
        </div>

        {/* Right Google Sign-In Panel */}
        <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          {/* Account Type Switcher */}
          <div className="mb-7">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                disabled={googleSubmitting}
                onClick={() => {
                  setAccountTab('teacher');
                  setAdminError('');
                }}
                className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-60 ${
                  accountTab === 'teacher'
                    ? 'bg-white text-[#0f1f4b] shadow-xs ring-1 ring-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="w-4 h-4" />
                Akun Guru
              </button>
              <button
                type="button"
                disabled={googleSubmitting}
                onClick={() => {
                  setAccountTab('admin');
                  setError('');
                }}
                className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-60 ${
                  accountTab === 'admin'
                    ? 'bg-[#0f1f4b] text-amber-200 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Akun Admin
              </button>
            </div>
          </div>

          {accountTab === 'teacher' ? (
            <div className="space-y-5">
              <div>
                <div className="text-xs font-semibold tracking-wider uppercase text-[#0f1f4b]">
                  Login Guru
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
                  Masuk ke Ruang Kerja
                </h1>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Gunakan akun Google sekolah (<span className="font-medium text-slate-800">belajar.id</span>) atau Gmail Anda. Seluruh arsip perangkat ajar otomatis tersimpan dan terbaca di semua perangkat.
                </p>
              </div>

              <button
                type="button"
                disabled={googleSubmitting}
                onClick={() => void handleGoogleTeacherLogin()}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold rounded-xl border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 hover:border-[#0f1f4b]/40 shadow-xs disabled:opacity-60 transition-all cursor-pointer"
              >
                {googleSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#0f1f4b]" />
                ) : (
                  <GoogleMark className="w-5 h-5 shrink-0" />
                )}
                <span>{googleSubmitting ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}</span>
              </button>

              {error && (
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-900 leading-relaxed">
                <CloudCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Setiap akun Google memiliki ruang kerja pribadi yang <strong>tersimpan otomatis</strong>. Jika email Anda sudah didaftarkan Admin, nama &amp; sekolah Anda langsung terhubung otomatis.
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-amber-700">
                  <ShieldCheck className="w-4 h-4" />
                  Login Administrator
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
                  Masuk sebagai Admin
                </h1>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Gunakan akun Google Administrator terdaftar untuk mengakses seluruh fitur perangkat ajar sekaligus mengelola <strong>Master Data Guru</strong>.
                </p>
              </div>

              <button
                type="button"
                disabled={googleSubmitting}
                onClick={() => void handleGoogleAdminLogin()}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-3 px-5 py-3 text-sm font-semibold rounded-xl bg-[#0f1f4b] text-white hover:bg-[#19306e] shadow-xs disabled:opacity-60 transition-all cursor-pointer"
              >
                {googleSubmitting ? (
                  <Loader2 className="w-5 h-5 animate-spin text-amber-300" />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                    <GoogleMark className="w-4 h-4" />
                  </span>
                )}
                <span>
                  {googleSubmitting ? 'Memverifikasi akun Admin...' : 'Masuk Admin dengan Google'}
                </span>
              </button>

              {adminError && (
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{adminError}</span>
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 leading-relaxed">
                <CloudCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Seluruh data akun guru dan arsip Admin <strong>tersimpan otomatis &amp; permanen di Cloud Firestore</strong> sehingga selalu terbaca di semua perangkat.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
