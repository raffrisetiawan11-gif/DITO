import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  LogIn,
  AlertCircle,
  Users,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  Loader2,
  UserCheck,
  Lock,
} from 'lucide-react';
import {
  MASCOT_IMAGE_URL,
  type PublicTeacherSummary,
  type TeacherAccount,
} from '../utils/teachersData';
import {
  claimAdminPassword,
  fetchAdminStatus,
  fetchPublicTeachers,
  loginAdmin,
  loginTeacher,
} from '../utils/authApi';
import { unlockSpeech } from '../utils/speech';
import {
  checkIsFirebaseAdmin,
  signInWithGooglePopup,
  signOutFirebase,
} from '../lib/firebase';
import { findLinkedTeacherForUser } from '../utils/cloudStore';

interface LoginViewProps {
  onLoginSuccess: (token: string, teacher: TeacherAccount) => void;
  onAdminLoginSuccess: (adminToken: string) => void;
  onCloudTeacherLogin?: (uid: string, teacher: TeacherAccount) => void;
  onCloudAdminLogin?: (uid: string, email: string, displayName: string) => void;
}

export function LoginView({
  onLoginSuccess,
  onAdminLoginSuccess,
  onCloudTeacherLogin,
  onCloudAdminLogin,
}: LoginViewProps) {
  const [accountTab, setAccountTab] = useState<'teacher' | 'admin'>('teacher');

  // Teacher login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [members, setMembers] = useState<PublicTeacherSummary[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  // Admin login state
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminSubmitting, setAdminSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingMembers(true);
    fetchPublicTeachers()
      .then((list) => {
        if (active) setMembers(list);
      })
      .catch(() => {
        if (active) setMembers([]);
      })
      .finally(() => {
        if (active) setLoadingMembers(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (accountTab !== 'admin' || adminConfigured !== null) return;
    let active = true;
    fetchAdminStatus()
      .then((status) => {
        if (active) setAdminConfigured(status.configured);
      })
      .catch(() => {
        if (active) setAdminConfigured(true);
      });
    return () => {
      active = false;
    };
  }, [accountTab, adminConfigured]);

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockSpeech();
    setError('');
    setSubmitting(true);
    try {
      const result = await loginTeacher(username, password);
      onLoginSuccess(result.token, result.teacher);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Username atau password tidak sesuai. Silakan periksa kembali akun anggota MGMP Anda.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockSpeech();
    setAdminError('');
    setAdminSubmitting(true);
    try {
      if (adminConfigured === false) {
        if (adminPassword.length < 4) {
          throw new Error('Password admin minimal 4 karakter.');
        }
        if (adminPassword !== adminConfirmPassword) {
          throw new Error('Konfirmasi password admin tidak cocok.');
        }
        const res = await claimAdminPassword(adminPassword, adminConfirmPassword);
        onAdminLoginSuccess(res.token);
      } else {
        const res = await loginAdmin(adminPassword);
        onAdminLoginSuccess(res.token);
      }
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Gagal masuk ke akun Admin. Periksa kembali password.',
      );
    } finally {
      setAdminSubmitting(false);
    }
  };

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
        username: (user.email || 'guru').split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '_').slice(0, 40),
        fullName: user.displayName || user.email || 'Guru Bahasa Inggris',
        nickname: (user.displayName || '').split(' ')[0] || 'Teacher',
        school: 'SMP Bahasa Inggris',
        googleEmail: (user.email || '').toLowerCase(),
        ownerUid: user.uid,
        isActive: true,
      };
      onCloudTeacherLogin?.(user.uid, account);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal masuk dengan Google. Silakan coba lagi.',
      );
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
        throw new Error('Akun Google ini bukan Admin DITO. Gunakan email Admin terdaftar.');
      }
      onCloudAdminLogin?.(user.uid, user.email || '', user.displayName || 'Administrator DITO');
    } catch (err) {
      setAdminError(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal masuk sebagai Admin dengan Google.',
      );
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const selectMember = (account: PublicTeacherSummary) => {
    setUsername(account.username);
    setPassword('');
    setError('');
    window.setTimeout(() => passwordInputRef.current?.focus(), 0);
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
                Masuk sebagai Guru atau Admin untuk menyusun perangkat ajar, modul pembelajaran, LKPD, naskah soal, prompt Gemini, dan mengelola anggota.
              </p>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 text-center md:text-left border-t border-white/10 pt-3">
            Kurikulum Merdeka · Ruang Kerja Guru Bahasa Inggris SMP
          </div>
        </div>

        {/* Right Login Form Panel */}
        <div className="md:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          {/* Account Type Switcher */}
          <div className="mb-6">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setAccountTab('teacher');
                  setAdminError('');
                }}
                className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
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
                onClick={() => {
                  setAccountTab('admin');
                  setError('');
                }}
                className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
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
            <>
              <div className="mb-5">
                <div className="text-xs font-semibold tracking-wider uppercase text-[#0f1f4b]">
                  Login Guru
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
                  Masuk ke Ruang Kerja
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Setiap akun guru memiliki arsip dan penyimpanan perangkat ajar tersendiri.
                </p>
              </div>

              {onCloudTeacherLogin && (
                <div className="mb-4 space-y-3">
                  <button
                    type="button"
                    disabled={googleSubmitting || submitting}
                    onClick={() => void handleGoogleTeacherLogin()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold rounded-lg border-2 border-[#0f1f4b] bg-white text-[#0f1f4b] hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {googleSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserCheck className="w-4 h-4" />
                    )}
                    {googleSubmitting ? 'Menghubungkan...' : 'Masuk dengan Google (Sinkron Semua Perangkat)'}
                  </button>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="h-px flex-1 bg-slate-200" />
                    <span>atau login username &amp; password</span>
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>
                </div>
              )}

              <form onSubmit={handleTeacherSubmit} className="space-y-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Username</span>
                  <input
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Contoh: budi_smpn1"
                    className="mt-1.5 w-full min-h-[42px] px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b] transition-colors"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Password</span>
                  <div className="relative mt-1.5">
                    <input
                      ref={passwordInputRef}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Masukkan password Anda"
                      className="w-full min-h-[42px] px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                {error && (
                  <div className="flex items-start gap-2 text-xs sm:text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-70 transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 text-amber-300 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4 text-amber-300" />
                  )}
                  {submitting ? 'Memverifikasi akun...' : 'Masuk sebagai Guru'}
                </button>
              </form>

              {/* Collapsible Registered Members Directory (NO passwords shown) */}
              <div className="mt-6 pt-5 border-t border-slate-200 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowMembers((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-[#0f1f4b] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    Daftar anggota MGMP terdaftar ({loadingMembers ? '...' : members.length})
                  </span>
                  {showMembers ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                {showMembers && (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                    {loadingMembers ? (
                      <div className="text-xs text-slate-500 py-2">Memuat daftar guru...</div>
                    ) : members.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">
                        Belum ada akun guru aktif. Silakan masuk sebagai Admin untuk menambahkan anggota.
                      </div>
                    ) : (
                      members.map((acc) => (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => selectMember(acc)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left rounded-md border border-slate-200 bg-slate-50 hover:bg-amber-50/60 hover:border-amber-300/70 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">{acc.fullName}</div>
                            <div className="text-[11px] text-slate-500 truncate">{acc.school}</div>
                          </div>
                          <span className="text-[11px] font-mono text-[#0f1f4b] shrink-0">
                            {acc.username}
                          </span>
                        </button>
                      ))
                    )}
                    <p className="text-[11px] text-slate-500 pt-1">
                      Klik nama untuk mengisi username otomatis, lalu masukkan password Anda.
                    </p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="mb-5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-amber-700">
                  <ShieldCheck className="w-4 h-4" />
                  Login Administrator
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
                  {adminConfigured === false ? 'Buat Password Admin' : 'Masuk sebagai Admin'}
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  {adminConfigured === false
                    ? 'Password admin belum diatur. Buat password baru untuk mengakses seluruh fitur DITO sekaligus Master Data Guru.'
                    : 'Akun Admin dapat menggunakan seluruh fitur perangkat ajar DITO sekaligus mengelola Master Data Guru.'}
                </p>
              </div>

              {onCloudAdminLogin && (
                <div className="mb-4 space-y-3">
                  <button
                    type="button"
                    disabled={googleSubmitting || adminSubmitting}
                    onClick={() => void handleGoogleAdminLogin()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#0f1f4b] text-amber-200 hover:bg-[#19306e] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {googleSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    {googleSubmitting ? 'Memverifikasi Google...' : 'Masuk dengan Google (Admin Cloud — Sinkron)'}
                  </button>
                  <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-1.5 leading-relaxed">
                    Disarankan: login Admin dengan Google agar <strong>password admin, data akun guru, dan arsip</strong> tersimpan permanen di Cloud Firestore &amp; terbaca di semua perangkat.
                  </p>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="h-px flex-1 bg-slate-200" />
                    <span>atau password server lokal</span>
                    <span className="h-px flex-1 bg-slate-200" />
                  </div>
                </div>
              )}

              {adminConfigured === null ? (
                <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Memeriksa status akun admin...
                </div>
              ) : (
                <form onSubmit={handleAdminSubmit} className="space-y-4">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">
                      {adminConfigured === false ? 'Password Admin Baru (min. 4 karakter)' : 'Password Admin'}
                    </span>
                    <div className="relative mt-1.5">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        required
                        minLength={adminConfigured === false ? 4 : 1}
                        value={adminPassword}
                        onChange={(e) => {
                          setAdminPassword(e.target.value);
                          if (adminError) setAdminError('');
                        }}
                        placeholder={
                          adminConfigured === false ? 'Buat password admin...' : 'Masukkan password admin'
                        }
                        className="w-full min-h-[42px] pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((v) => !v)}
                        aria-label={showAdminPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  {adminConfigured === false && (
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">Konfirmasi Password Admin</span>
                      <input
                        type={showAdminPassword ? 'text' : 'password'}
                        required
                        minLength={4}
                        value={adminConfirmPassword}
                        onChange={(e) => {
                          setAdminConfirmPassword(e.target.value);
                          if (adminError) setAdminError('');
                        }}
                        placeholder="Ulangi password admin"
                        className="mt-1.5 w-full min-h-[42px] px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/25 focus:border-amber-600"
                      />
                    </label>
                  )}

                  {adminError && (
                    <div className="flex items-start gap-2 text-xs sm:text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{adminError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={adminSubmitting}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-amber-500 text-[#0c1a3f] hover:bg-amber-400 disabled:opacity-70 transition-colors cursor-pointer"
                  >
                    {adminSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    {adminSubmitting
                      ? 'Memverifikasi...'
                      : adminConfigured === false
                        ? 'Simpan & Masuk sebagai Admin'
                        : 'Masuk sebagai Admin'}
                  </button>
                </form>
              )}

              <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 leading-relaxed">
                Sebagai Admin, Anda memperoleh akses penuh ke semua fitur DITO (Modul Ajar, LKPD, Soal, Perangkat, Generator Prompt) ditambah menu khusus <strong>Master Data Guru</strong>.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
