import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CloudCheck,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  School,
  ShieldCheck,
  User,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  MASCOT_IMAGE_URL,
  deriveNickname,
  type TeacherAccount,
} from '../utils/teachersData';
import { unlockSpeech } from '../utils/speech';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  checkIsFirebaseAdmin,
  extractDisplayUsername,
  formatFriendlyAuthError,
  isSyntheticAccountEmail,
  registerTeacherWithIdentifierPassword,
  resendVerificationEmailForCurrentUser,
  sendPasswordResetForIdentifier,
  signInWithIdentifierPassword,
  signOutFirebase,
} from '../lib/firebase';
import { findLinkedTeacherForUser } from '../utils/cloudStore';

interface LoginViewProps {
  onCloudTeacherLogin: (uid: string, teacher: TeacherAccount) => void;
  onCloudAdminLogin: (
    uid: string,
    email: string,
    displayName: string,
    openMasterData?: boolean,
  ) => void;
}

export function LoginView({
  onCloudTeacherLogin,
  onCloudAdminLogin,
}: LoginViewProps) {
  const [accountTab, setAccountTab] = useState<'teacher' | 'admin'>('teacher');
  const [teacherMode, setTeacherMode] = useState<'login' | 'register'>('login');
  const [openMasterDataAfterLogin, setOpenMasterDataAfterLogin] = useState(false);

  // Teacher Login Form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Teacher Registration Form
  const [regFullName, setRegFullName] = useState('');
  const [regSchool, setRegSchool] = useState('');
  const [regIdentifier, setRegIdentifier] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Admin Login Form
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // UI Status
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [adminError, setAdminError] = useState('');
  const [adminInfo, setAdminInfo] = useState('');
  const [needsAdminVerification, setNeedsAdminVerification] = useState(false);

  const resetMessages = () => {
    setError('');
    setInfo('');
    setAdminError('');
    setAdminInfo('');
  };

  const handleTeacherLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockSpeech();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      const cred = await signInWithIdentifierPassword(identifier, password);
      const user = cred.user;
      const linked = await findLinkedTeacherForUser(
        user.uid,
        user.email || '',
        Boolean(user.emailVerified),
      );
      if (linked && !linked.isActive) {
        await signOutFirebase();
        throw new Error('Akun guru ini sedang dinonaktifkan oleh Admin.');
      }
      const isSynthetic = isSyntheticAccountEmail(user.email);
      const username = extractDisplayUsername(user.email);
      const fullName = user.displayName || username || 'Guru Bahasa Inggris';
      const account: TeacherAccount = linked || {
        id: `user_${user.uid}`,
        username,
        fullName,
        nickname: deriveNickname(fullName) || 'Teacher',
        school: 'SMP Bahasa Inggris',
        googleEmail: isSynthetic ? '' : (user.email || '').toLowerCase(),
        ownerUid: user.uid,
        isActive: true,
      };
      onCloudTeacherLogin(user.uid, account);
    } catch (err) {
      setError(formatFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTeacherRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockSpeech();
    setError('');
    setInfo('');

    const cleanName = regFullName.trim();
    const cleanSchool = regSchool.trim();
    if (cleanName.length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (cleanSchool.length < 2) {
      setError('Asal sekolah minimal 2 karakter.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setError('Konfirmasi password tidak cocok. Pastikan kedua password sama.');
      return;
    }

    setSubmitting(true);
    try {
      const cred = await registerTeacherWithIdentifierPassword(
        regIdentifier,
        regPassword,
        cleanName,
      );
      const user = cred.user;
      const isSynthetic = isSyntheticAccountEmail(user.email);
      const account: TeacherAccount = {
        id: `user_${user.uid}`,
        username: extractDisplayUsername(user.email),
        fullName: cleanName,
        nickname: deriveNickname(cleanName) || 'Teacher',
        school: cleanSchool,
        googleEmail: isSynthetic ? '' : (user.email || '').toLowerCase(),
        ownerUid: user.uid,
        isActive: true,
      };
      onCloudTeacherLogin(user.uid, account);
    } catch (err) {
      setError(formatFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setInfo('');
    if (!identifier.trim()) {
      setError('Masukkan alamat email Anda terlebih dahulu, lalu klik "Lupa password?".');
      return;
    }
    setSubmitting(true);
    try {
      await sendPasswordResetForIdentifier(identifier);
      setInfo(
        `Tautan reset password telah dikirim ke ${identifier.trim().toLowerCase()}. Periksa kotak masuk atau folder spam email Anda.`,
      );
    } catch (err) {
      setError(formatFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockSpeech();
    setAdminError('');
    setAdminInfo('');
    setNeedsAdminVerification(false);
    setSubmitting(true);
    try {
      const cred = await signInWithIdentifierPassword(adminEmail, adminPassword);
      const user = cred.user;
      const allowed = await checkIsFirebaseAdmin();
      if (!allowed) {
        if (
          !user.emailVerified &&
          (user.email || '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()
        ) {
          setNeedsAdminVerification(true);
          setAdminError(
            'Email Admin belum terverifikasi. Klik tombol "Kirim Email Verifikasi" di bawah, buka tautan di kotak masuk Anda, lalu login kembali.',
          );
          return;
        }
        await signOutFirebase();
        throw new Error('Akun ini bukan Admin DITO. Gunakan email Admin yang terdaftar.');
      }
      onCloudAdminLogin(
        user.uid,
        user.email || '',
        user.displayName || 'Administrator DITO',
        openMasterDataAfterLogin,
      );
    } catch (err) {
      setAdminError(formatFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminForgotPassword = async () => {
    setAdminError('');
    setAdminInfo('');
    if (!adminEmail.trim()) {
      setAdminError('Masukkan email Admin Anda terlebih dahulu, lalu klik "Lupa / Atur Password?".');
      return;
    }
    setSubmitting(true);
    try {
      await sendPasswordResetForIdentifier(adminEmail);
      setAdminInfo(
        `Tautan pembuatan/reset password Admin telah dikirim ke ${adminEmail.trim().toLowerCase()}. Periksa kotak masuk atau folder spam email Anda.`,
      );
    } catch (err) {
      setAdminError(formatFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendAdminVerification = async () => {
    setAdminError('');
    setAdminInfo('');
    setSubmitting(true);
    try {
      await resendVerificationEmailForCurrentUser();
      await signOutFirebase();
      setNeedsAdminVerification(false);
      setAdminInfo(
        'Email verifikasi telah dikirim. Silakan klik tautan verifikasi di kotak masuk email Admin Anda, lalu masuk kembali.',
      );
    } catch (err) {
      setAdminError(formatFriendlyAuthError(err));
    } finally {
      setSubmitting(false);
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
                Masuk dengan username atau email dan password pribadi Anda — tanpa perlu akun Google. Setiap guru memiliki ruang simpan Cloud yang terpisah.
              </p>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 text-center md:text-left border-t border-white/10 pt-3">
            Kurikulum Merdeka · Penyimpanan Terpisah per Guru
          </div>
        </div>

        {/* Right Auth Panel */}
        <div className="md:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
          {/* Account Type Switcher */}
          <div className="mb-6">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setAccountTab('teacher');
                  setOpenMasterDataAfterLogin(false);
                  setNeedsAdminVerification(false);
                  resetMessages();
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
                disabled={submitting}
                onClick={() => {
                  setAccountTab('admin');
                  setOpenMasterDataAfterLogin(false);
                  resetMessages();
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
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-xs font-semibold tracking-wider uppercase text-[#0f1f4b]">
                    {teacherMode === 'login' ? 'Login Guru' : 'Registrasi Guru Baru'}
                  </div>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
                    {teacherMode === 'login' ? 'Masuk ke Ruang Kerja' : 'Buat Akun Guru DITO'}
                  </h1>
                </div>

                {/* Login / Register Toggle */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setTeacherMode('login');
                      resetMessages();
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      teacherMode === 'login'
                        ? 'bg-white text-[#0f1f4b] shadow-xs ring-1 ring-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setTeacherMode('register');
                      resetMessages();
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      teacherMode === 'register'
                        ? 'bg-white text-[#0f1f4b] shadow-xs ring-1 ring-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Daftar Akun
                  </button>
                </div>
              </div>

              {teacherMode === 'login' ? (
                <form onSubmit={handleTeacherLogin} className="space-y-3.5">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">Username atau Email</span>
                    <div className="relative mt-1.5">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="Contoh: budi.santoso atau budi@smp.sch.id"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                      />
                    </div>
                  </label>

                  <label className="block">
                    <span className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>Password</span>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleForgotPassword()}
                        className="font-medium text-[#0f1f4b] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Lupa password?
                      </button>
                    </span>
                    <div className="relative mt-1.5">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan password Anda"
                        className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                        className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#0f1f4b] text-white hover:bg-[#19306e] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                    ) : (
                      <UserCheck className="w-4 h-4" />
                    )}
                    <span>{submitting ? 'Memverifikasi akun...' : 'Masuk ke Ruang Kerja'}</span>
                  </button>
                </form>
              ) : (
                <form onSubmit={handleTeacherRegister} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">Nama Lengkap</span>
                      <div className="relative mt-1">
                        <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={regFullName}
                          onChange={(e) => setRegFullName(e.target.value)}
                          placeholder="Contoh: Budi Santoso, S.Pd."
                          className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                        />
                      </div>
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">Asal Sekolah</span>
                      <div className="relative mt-1">
                        <School className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={regSchool}
                          onChange={(e) => setRegSchool(e.target.value)}
                          placeholder="Contoh: SMPN 1 Kota"
                          className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                        />
                      </div>
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-xs font-semibold text-slate-700">Username atau Email</span>
                    <div className="relative mt-1">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        autoComplete="username"
                        value={regIdentifier}
                        onChange={(e) => setRegIdentifier(e.target.value)}
                        placeholder="Contoh: budi.santoso atau budi@smp.sch.id"
                        className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                      />
                    </div>
                    <span className="block text-[11px] text-slate-500 mt-1">
                      Boleh cukup username tanpa email (huruf kecil, angka, titik, _ atau -).
                    </span>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">Password (min. 6)</span>
                      <div className="relative mt-1">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full pl-9 pr-9 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword((prev) => !prev)}
                          aria-label={showRegPassword ? 'Sembunyikan password' : 'Lihat password'}
                          className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </label>

                    <label className="block">
                      <span className="text-xs font-semibold text-slate-700">Ulangi Password</span>
                      <div className="relative mt-1">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={regPasswordConfirm}
                          onChange={(e) => setRegPasswordConfirm(e.target.value)}
                          placeholder="Ketik ulang password"
                          className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                        />
                      </div>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-emerald-700 text-white hover:bg-emerald-800 shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>{submitting ? 'Membuat akun guru...' : 'Buat Akun Guru & Mulai'}</span>
                  </button>
                </form>
              )}

              {error && (
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {info && (
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{info}</span>
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 px-4 py-3 text-xs text-emerald-900 leading-relaxed">
                <CloudCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Setiap akun guru memiliki <strong>ruang simpan pribadi yang terpisah</strong> dan tersinkron otomatis ke Cloud Firestore sehingga arsip tidak pernah tercampur antar guru.
                </span>
              </div>

              {/* Dedicated direct access button to Master Data Guru */}
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setAccountTab('admin');
                    setOpenMasterDataAfterLogin(true);
                    resetMessages();
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[#0f1f4b] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <span className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
                    <Users className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Akses Langsung Master Data Guru</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-amber-700 shrink-0" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-amber-700">
                  <ShieldCheck className="w-4 h-4" />
                  Login Administrator
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
                  Masuk sebagai Admin
                </h1>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  Gunakan email dan password Administrator DITO untuk mengakses seluruh fitur sekaligus mengelola <strong>Master Data Guru</strong>.
                </p>
              </div>

              <form onSubmit={handleAdminLogin} className="space-y-3.5">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Email Admin</span>
                  <div className="relative mt-1.5">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoComplete="username"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@sekolah.sch.id"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
                    <span>Password Admin</span>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleAdminForgotPassword()}
                      className="font-medium text-[#0f1f4b] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Lupa / Atur Password?
                    </button>
                  </span>
                  <div className="relative mt-1.5">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showAdminPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Masukkan password Admin"
                      className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword((prev) => !prev)}
                      aria-label={showAdminPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#0f1f4b] text-white hover:bg-[#19306e] shadow-xs disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                  ) : openMasterDataAfterLogin ? (
                    <Users className="w-4 h-4 text-amber-300" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-amber-300" />
                  )}
                  <span>
                    {submitting
                      ? 'Memverifikasi akun Admin...'
                      : openMasterDataAfterLogin
                        ? 'Masuk & Buka Master Data Guru'
                        : 'Masuk sebagai Admin'}
                  </span>
                </button>
              </form>

              {openMasterDataAfterLogin && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                  <span className="inline-flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    Setelah verifikasi Admin, langsung membuka <strong>Master Data Guru</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenMasterDataAfterLogin(false)}
                    className="text-[11px] font-semibold text-amber-800 hover:underline shrink-0 cursor-pointer"
                  >
                    Ubah
                  </button>
                </div>
              )}

              {needsAdminVerification && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSendAdminVerification()}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Mail className="w-4 h-4" />
                  <span>Kirim Email Verifikasi Admin</span>
                </button>
              )}

              {adminError && (
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-red-800 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{adminError}</span>
                </div>
              )}

              {adminInfo && (
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{adminInfo}</span>
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 leading-relaxed">
                <CloudCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  Baru beralih dari login Google? Masukkan email Admin lalu klik <strong>Lupa / Atur Password?</strong> untuk menerima tautan pembuatan password. Hak akses Admin tetap dilindungi verifikasi di Cloud Firestore.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
