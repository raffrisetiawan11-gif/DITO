import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Plus,
  Search,
  Pencil,
  Trash2,
  Volume2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  LogOut,
  Users,
  UserCheck,
  UserX,
  X,
  Loader2,
  ArrowLeft,
  Copy,
  Check,
} from 'lucide-react';
import {
  MASCOT_IMAGE_URL,
  buildWelcomeGreeting,
  deriveNickname,
  getGreetingName,
  type TeacherAccount,
} from '../utils/teachersData';
import {
  changeAdminPassword,
  claimAdminPassword,
  createAdminTeacher,
  deleteAdminTeacher,
  fetchAdminStatus,
  fetchAdminTeachers,
  loginAdmin,
  logoutAdmin,
  updateAdminTeacher,
} from '../utils/authApi';
import {
  deleteCloudTeacherAdmin,
  fetchCloudAdminAuth,
  fetchCloudTeachersAdmin,
  saveCloudAdminPasscode,
  saveCloudTeacherAdmin,
  verifyPasscode,
} from '../utils/cloudStore';

interface MasterDataViewProps {
  adminToken: string;
  onAdminTokenChange: (token: string) => void;
  activeTeacher: TeacherAccount | null;
  onActiveTeacherUpdated: (teacher: TeacherAccount) => void;
  onPreviewTeacher: (teacher: TeacherAccount) => void;
  onBackToLogin?: () => void;
  isCloudMode?: boolean;
}

interface TeacherFormState {
  id?: string;
  username: string;
  fullName: string;
  nickname: string;
  school: string;
  googleEmail: string;
  password: string;
  isActive: boolean;
}

const EMPTY_FORM: TeacherFormState = {
  username: '',
  fullName: '',
  nickname: '',
  school: '',
  googleEmail: '',
  password: '',
  isActive: true,
};

function suggestUsername(fullName: string, school: string): string {
  const cleanName = fullName
    .toLowerCase()
    .replace(/\b(mr|ms|mrs|dr|drs|dra|hj|h)\.?\s+/g, '')
    .replace(/,.*/, '')
    .trim()
    .split(/\s+/)[0] || '';
  const cleanSchool = school
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 10);
  const slug = [cleanName.replace(/[^a-z0-9]+/g, ''), cleanSchool]
    .filter(Boolean)
    .join('_');
  return slug.slice(0, 40);
}

export function MasterDataView({
  adminToken,
  onAdminTokenChange,
  activeTeacher,
  onActiveTeacherUpdated,
  onPreviewTeacher,
  onBackToLogin,
  isCloudMode = false,
}: MasterDataViewProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [source, setSource] = useState<'env' | 'claimed' | 'none'>('none');

  // Admin auth forms
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirm, setAdminConfirm] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  // Teacher list state
  const [teachers, setTeachers] = useState<TeacherAccount[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [showAllPasswords, setShowAllPasswords] = useState(true);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TeacherAccount | null>(null);
  const [form, setForm] = useState<TeacherFormState>(EMPTY_FORM);
  const [usernameEditedManually, setUsernameEditedManually] = useState(false);
  const [showTeacherPass, setShowTeacherPass] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<TeacherAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Change admin password modal
  const [changePassOpen, setChangePassOpen] = useState(false);
  const [currAdminPass, setCurrAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmNewAdminPass, setConfirmNewAdminPass] = useState('');
  const [changePassSubmitting, setChangePassSubmitting] = useState(false);
  const [changePassError, setChangePassError] = useState('');

  const flash = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  const loadTeachers = useCallback(
    async (token: string) => {
      setListLoading(true);
      try {
        const list = isCloudMode
          ? await fetchCloudTeachersAdmin()
          : await fetchAdminTeachers(token);
        setTeachers(list);
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (!isCloudMode && status === 401) {
          onAdminTokenChange('');
          setAuthError('Sesi admin berakhir. Silakan masukkan kembali password admin.');
        } else {
          flash('error', err instanceof Error ? err.message : 'Gagal memuat master data guru.');
        }
      } finally {
        setListLoading(false);
      }
    },
    [flash, isCloudMode, onAdminTokenChange],
  );

  useEffect(() => {
    let active = true;
    setStatusLoading(true);
    if (isCloudMode) {
      fetchCloudAdminAuth()
        .then((res) => {
          if (!active) return;
          setConfigured(res.configured);
          setSource(res.configured ? 'claimed' : 'none');
          void loadTeachers('');
        })
        .catch(() => {
          if (active) {
            setConfigured(false);
            void loadTeachers('');
          }
        })
        .finally(() => {
          if (active) setStatusLoading(false);
        });
      return () => {
        active = false;
      };
    }

    fetchAdminStatus(adminToken || undefined)
      .then((res) => {
        if (!active) return;
        setConfigured(res.configured);
        setSource(res.source);
        if (adminToken && !res.authenticated) {
          onAdminTokenChange('');
        } else if (adminToken && res.authenticated) {
          void loadTeachers(adminToken);
        }
      })
      .catch(() => {
        if (active) {
          setAuthError('Tidak dapat terhubung ke server untuk memeriksa status admin.');
        }
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, [adminToken, isCloudMode, loadTeachers, onAdminTokenChange]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await claimAdminPassword(adminPassword, adminConfirm);
      setConfigured(true);
      setSource(res.source);
      setAdminPassword('');
      setAdminConfirm('');
      onAdminTokenChange(res.token);
      flash('success', 'Password admin berhasil dibuat. Master Data Guru siap dikelola.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal membuat password admin.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await loginAdmin(adminPassword);
      setConfigured(true);
      setSource(res.source);
      setAdminPassword('');
      onAdminTokenChange(res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Password admin tidak sesuai.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminLock = async () => {
    if (adminToken) {
      await logoutAdmin(adminToken);
    }
    onAdminTokenChange('');
    setTeachers([]);
    setAuthError('');
  };

  const openAddModal = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setUsernameEditedManually(false);
    setShowTeacherPass(true);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (teacher: TeacherAccount) => {
    setEditing(teacher);
    setForm({
      id: teacher.id,
      username: teacher.username,
      fullName: teacher.fullName,
      nickname: teacher.nickname || '',
      school: teacher.school,
      googleEmail: teacher.googleEmail || '',
      password: teacher.password || '',
      isActive: teacher.isActive,
    });
    setUsernameEditedManually(true);
    setShowTeacherPass(true);
    setFormError('');
    setModalOpen(true);
  };

  const handleCopyCredentials = async (teacher: TeacherAccount) => {
    const passText = teacher.password ? teacher.password : '(belum tercatat, silakan edit)';
    const text = `Akun DITO (Digital Teacher Organizer)\nNama: ${teacher.fullName}\nSekolah: ${teacher.school}\nUsername: ${teacher.username}\nPassword: ${passText}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(teacher.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === teacher.id ? '' : prev)), 2000);
    } catch {
      flash('error', 'Gagal menyalin ke clipboard.');
    }
  };

  const isPasswordVisible = (id: string) =>
    revealedIds[id] !== undefined ? revealedIds[id] : showAllPasswords;

  const toggleRowPassword = (id: string) => {
    setRevealedIds((prev) => {
      const current = prev[id] !== undefined ? prev[id] : showAllPasswords;
      return { ...prev, [id]: !current };
    });
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSubmitting(true);
    try {
      if (isCloudMode) {
        const trimmedPass = form.password.trim();
        const saved = await saveCloudTeacherAdmin({
          id: editing?.id,
          username: form.username.trim().toLowerCase(),
          fullName: form.fullName.trim(),
          nickname: form.nickname.trim(),
          school: form.school.trim(),
          googleEmail: form.googleEmail.trim().toLowerCase(),
          isActive: form.isActive,
          ...(trimmedPass ? { password: trimmedPass } : {}),
        });
        setTeachers((prev) =>
          editing
            ? prev.map((t) => (t.id === saved.id ? saved : t))
            : [...prev, saved],
        );
        if (activeTeacher && activeTeacher.id === saved.id && saved.isActive) {
          onActiveTeacherUpdated(saved);
        }
        flash(
          'success',
          editing
            ? `Data "${saved.fullName}" berhasil diperbarui di Cloud Firestore.`
            : `Akun guru "${saved.fullName}" berhasil ditambahkan ke Cloud Firestore.`,
        );
        setModalOpen(false);
        return;
      }

      if (editing) {
        const trimmedPass = form.password.trim();
        const shouldUpdatePass = trimmedPass !== '' && trimmedPass !== (editing.password || '');
        const updated = await updateAdminTeacher(adminToken, editing.id, {
          username: form.username.trim().toLowerCase(),
          fullName: form.fullName.trim(),
          nickname: form.nickname.trim(),
          school: form.school.trim(),
          isActive: form.isActive,
          ...(shouldUpdatePass ? { password: trimmedPass } : {}),
        });
        setTeachers((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        if (activeTeacher && activeTeacher.id === updated.id && updated.isActive) {
          onActiveTeacherUpdated(updated);
        }
        flash(
          'success',
          shouldUpdatePass
            ? `Data & password "${updated.fullName}" berhasil diperbarui.`
            : `Data "${updated.fullName}" berhasil diperbarui.`,
        );
      } else {
        const created = await createAdminTeacher(adminToken, {
          username: form.username.trim().toLowerCase(),
          fullName: form.fullName.trim(),
          nickname: form.nickname.trim(),
          school: form.school.trim(),
          password: form.password,
          isActive: form.isActive,
        });
        setTeachers((prev) => [...prev, created]);
        flash('success', `Akun guru "${created.fullName}" berhasil ditambahkan.`);
      }
      setModalOpen(false);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (!isCloudMode && status === 401) {
        setModalOpen(false);
        onAdminTokenChange('');
        setAuthError('Sesi admin berakhir. Silakan login ulang sebagai admin.');
      } else {
        setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data guru.');
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleQuickToggleActive = async (teacher: TeacherAccount) => {
    try {
      const updated = isCloudMode
        ? await saveCloudTeacherAdmin({
            id: teacher.id,
            username: teacher.username,
            fullName: teacher.fullName,
            nickname: teacher.nickname || '',
            school: teacher.school,
            googleEmail: teacher.googleEmail || '',
            isActive: !teacher.isActive,
          })
        : await updateAdminTeacher(adminToken, teacher.id, {
            username: teacher.username,
            fullName: teacher.fullName,
            nickname: teacher.nickname || '',
            school: teacher.school,
            isActive: !teacher.isActive,
          });
      setTeachers((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (activeTeacher && activeTeacher.id === updated.id && updated.isActive) {
        onActiveTeacherUpdated(updated);
      }
      flash(
        'success',
        `${updated.fullName} sekarang berstatus ${updated.isActive ? 'Aktif' : 'Nonaktif'}.`,
      );
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Gagal mengubah status akun.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (isCloudMode) {
        await deleteCloudTeacherAdmin(deleteTarget.id);
      } else {
        await deleteAdminTeacher(adminToken, deleteTarget.id);
      }
      setTeachers((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      flash('success', `Akun "${deleteTarget.fullName}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      flash('error', err instanceof Error ? err.message : 'Gagal menghapus akun guru.');
    } finally {
      setDeleting(false);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePassError('');
    setChangePassSubmitting(true);
    try {
      if (isCloudMode) {
        if (newAdminPass.length < 4) {
          throw new Error('Password admin baru minimal 4 karakter.');
        }
        if (newAdminPass !== confirmNewAdminPass) {
          throw new Error('Konfirmasi password admin baru tidak cocok.');
        }
        const existingAuth = await fetchCloudAdminAuth();
        if (existingAuth.configured && existingAuth.passcodeSalt && existingAuth.passcodeHash) {
          const ok = await verifyPasscode(currAdminPass, existingAuth.passcodeSalt, existingAuth.passcodeHash);
          if (!ok) {
            throw new Error('Password admin saat ini tidak sesuai.');
          }
        }
        await saveCloudAdminPasscode(newAdminPass);
        setConfigured(true);
        setSource('claimed');
        setCurrAdminPass('');
        setNewAdminPass('');
        setConfirmNewAdminPass('');
        setChangePassOpen(false);
        flash('success', 'Password admin tersimpan permanen di Cloud Firestore.');
        return;
      }
      await changeAdminPassword(adminToken, currAdminPass, newAdminPass, confirmNewAdminPass);
      setCurrAdminPass('');
      setNewAdminPass('');
      setConfirmNewAdminPass('');
      setChangePassOpen(false);
      flash('success', 'Password admin berhasil diperbarui.');
    } catch (err) {
      setChangePassError(err instanceof Error ? err.message : 'Gagal mengganti password admin.');
    } finally {
      setChangePassSubmitting(false);
    }
  };

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (statusFilter === 'active' && !t.isActive) return false;
      if (statusFilter === 'inactive' && t.isActive) return false;
      if (!q) return true;
      return (
        t.fullName.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q) ||
        t.school.toLowerCase().includes(q)
      );
    });
  }, [search, statusFilter, teachers]);

  const counts = useMemo(
    () => ({
      total: teachers.length,
      active: teachers.filter((t) => t.isActive).length,
      inactive: teachers.filter((t) => !t.isActive).length,
    }),
    [teachers],
  );

  // Loading status state
  if (statusLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-slate-500 gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#0f1f4b]" />
        <span className="text-sm">Memeriksa akses Master Data Admin...</span>
      </div>
    );
  }

  // First-Run Setup or Admin Sign-In Gate (only for legacy non-cloud mode)
  if (!isCloudMode && !adminToken) {
    const isSetup = !configured;
    return (
      <div className="max-w-lg mx-auto py-4 sm:py-8">
        {onBackToLogin && (
          <button
            type="button"
            onClick={onBackToLogin}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0f1f4b] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke halaman login guru
          </button>
        )}

        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="bg-[#0c1a3f] px-6 py-5 text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center shrink-0">
              {isSetup ? (
                <KeyRound className="w-5 h-5 text-amber-300" />
              ) : (
                <Lock className="w-5 h-5 text-amber-300" />
              )}
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Administrasi MGMP
              </div>
              <h1 className="text-lg font-bold leading-snug">
                {isSetup ? 'Atur Password Admin Pertama' : 'Verifikasi Akses Admin'}
              </h1>
            </div>
          </div>

          <form
            onSubmit={isSetup ? handleClaimAdmin : handleAdminLogin}
            className="p-6 space-y-4"
          >
            <p className="text-sm text-slate-600 leading-relaxed">
              {isSetup
                ? 'Belum ada password admin yang diatur. Buat password admin pertama untuk mengunci dan mengelola Master Data Guru beserta password login.'
                : 'Masukkan password admin untuk mengelola daftar guru, username, password login, dan sapaan maskot Dito.'}
            </p>

            {isSetup && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
                Password ini disimpan dalam bentuk terenkripsi (hash) pada server. Anda juga dapat mengatur variabel <span className="font-mono font-semibold">ADMIN_PASSCODE</span> di panel Settings → Secrets agar selalu menjadi prioritas utama.
              </div>
            )}

            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                {isSetup ? 'Password Admin (minimal 4 karakter)' : 'Password Admin'}
              </span>
              <div className="relative mt-1.5">
                <input
                  type={showAdminPass ? 'text' : 'password'}
                  required
                  minLength={isSetup ? 4 : 1}
                  autoComplete={isSetup ? 'new-password' : 'current-password'}
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder={isSetup ? 'Buat password admin sederhana' : 'Masukkan password admin'}
                  className="w-full px-3.5 py-2.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPass((v) => !v)}
                  aria-label={showAdminPass ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            {isSetup && (
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Konfirmasi Password Admin</span>
                <input
                  type={showAdminPass ? 'text' : 'password'}
                  required
                  minLength={4}
                  autoComplete="new-password"
                  value={adminConfirm}
                  onChange={(e) => {
                    setAdminConfirm(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder="Ulangi password admin"
                  className="mt-1.5 w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
            )}

            {authError && (
              <div className="flex items-start gap-2 text-xs sm:text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-70 transition-colors cursor-pointer"
            >
              {authSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-amber-300" />
              )}
              {isSetup ? 'Simpan & Buka Master Data' : 'Buka Master Data Guru'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const previewGreetingText = buildWelcomeGreeting({
    fullName: form.fullName,
    nickname: form.nickname,
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 p-1 border border-amber-200 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src={MASCOT_IMAGE_URL}
              alt="Karakter DITO"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Master Data Guru (Admin)
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                {source === 'env' ? 'Kunci dari Environment' : 'Password Terlindungi'}
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1">
              Kelola data guru, username, dan password login DITO. Nama panggilan tiap guru langsung terintegrasi dengan sapaan teks &amp; suara karakter DITO saat login.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onBackToLogin && (
            <button
              type="button"
              onClick={onBackToLogin}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Login Guru
            </button>
          )}
          {source === 'claimed' && (
            <button
              type="button"
              onClick={() => {
                setChangePassError('');
                setCurrAdminPass('');
                setNewAdminPass('');
                setConfirmNewAdminPass('');
                setChangePassOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#0f1f4b]" />
              Ubah Password Admin
            </button>
          )}
          <button
            type="button"
            onClick={handleAdminLock}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Kunci Admin
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] cursor-pointer"
          >
            <Plus className="w-4 h-4 text-amber-300" />
            Tambah Guru Baru
          </button>
        </div>
      </div>

      <div className={`flex items-center gap-2 text-xs border rounded-lg px-3.5 py-2 ${
        isCloudMode
          ? 'text-emerald-900 bg-emerald-50 border-emerald-200'
          : 'text-amber-900 bg-amber-50 border-amber-200'
      }`}>
        <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${isCloudMode ? 'text-emerald-600' : 'text-amber-600'}`} />
        <span>
          {isCloudMode ? (
            <>
              <strong>Cloud Firestore Aktif:</strong> Semua perubahan akun guru, email Google tertaut, dan password admin <strong>tersimpan permanen &amp; terbaca di semua perangkat</strong>.
            </>
          ) : (
            <>
              Mode server lokal: agar data akun dan password admin terbaca di semua perangkat, silakan keluar lalu login kembali melalui tombol <strong>Masuk dengan Google (Admin Cloud)</strong>.
            </>
          )}
        </span>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-lg text-sm border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-[#0f1f4b]" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Total Guru Terdaftar</div>
            <div className="text-2xl font-bold text-slate-900 tabular-nums">{counts.total}</div>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Akun Aktif</div>
            <div className="text-2xl font-bold text-emerald-700 tabular-nums">{counts.active}</div>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
            <UserX className="w-5 h-5 text-slate-500" />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Akun Nonaktif</div>
            <div className="text-2xl font-bold text-slate-700 tabular-nums">{counts.inactive}</div>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama guru, username, atau asal sekolah..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRevealedIds({});
                setShowAllPasswords((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {showAllPasswords ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                  Sembunyikan Password
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[#0f1f4b]" />
                  Tampilkan Semua Password
                </>
              )}
            </button>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 self-start sm:self-auto">
              {([
                ['all', 'Semua'],
                ['active', 'Aktif'],
                ['inactive', 'Nonaktif'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    statusFilter === key
                      ? 'bg-[#0f1f4b] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Simple note for internal MGMP use */}
        <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-100 text-[11px] text-slate-500">
          Gunakan kode/password sederhana khusus MGMP (disarankan tidak memakai password email pribadi atau perbankan).
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-3 px-4 w-12">No</th>
                <th className="py-3 px-4">Nama Lengkap (Sapaan Login)</th>
                <th className="py-3 px-4">Asal Sekolah</th>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">Password</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {listLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0f1f4b]" />
                      Memuat data guru...
                    </div>
                  </td>
                </tr>
              ) : filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    {teachers.length === 0
                      ? 'Belum ada data guru. Klik "Tambah Guru Baru" untuk menambahkan akun.'
                      : 'Tidak ada data guru yang cocok dengan pencarian Anda.'}
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((teacher, idx) => {
                  const isCurrent = activeTeacher?.id === teacher.id;
                  return (
                    <tr key={teacher.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                          <span>{teacher.fullName}</span>
                          {isCurrent && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                              Sedang Login
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Sapaan Dito: <span className="font-medium text-[#0f1f4b]">{getGreetingName(teacher)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{teacher.school}</td>
                      <td className="py-3 px-4">
                        <span className="font-mono text-xs px-2 py-1 rounded bg-slate-100 text-[#0f1f4b]">
                          {teacher.username}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {teacher.password ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono text-xs px-2 py-1 rounded bg-amber-50 border border-amber-200/80 text-slate-900">
                              {isPasswordVisible(teacher.id) ? teacher.password : '••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleRowPassword(teacher.id)}
                              aria-label={isPasswordVisible(teacher.id) ? 'Sembunyikan password' : 'Tampilkan password'}
                              className="p-1 text-slate-400 hover:text-[#0f1f4b] cursor-pointer"
                            >
                              {isPasswordVisible(teacher.id) ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            Belum tercatat (klik Edit)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => handleQuickToggleActive(teacher)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                            teacher.isActive
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                          }`}
                          title="Klik untuk mengaktifkan / menonaktifkan akun"
                        >
                          {teacher.isActive ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void handleCopyCredentials(teacher)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
                            title="Salin username & password untuk dibagikan ke guru"
                          >
                            {copiedId === teacher.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span className="text-emerald-700">Tersalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-slate-500" />
                                <span>Salin</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onPreviewTeacher(teacher)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#0f1f4b] bg-amber-50 border border-amber-200 hover:bg-amber-100 cursor-pointer"
                            title="Preview sapaan teks & suara Dito untuk guru ini"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Sapa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(teacher)}
                            className="p-1.5 rounded-md text-slate-600 hover:text-[#0f1f4b] hover:bg-slate-100 cursor-pointer"
                            title="Edit data & reset password"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(teacher)}
                            className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                            title="Hapus akun guru"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Teacher Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-[#0c1a3f] px-5 py-4 text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  Master Data Guru
                </div>
                <h2 className="text-base font-bold">
                  {editing ? 'Edit Data & Reset Password Guru' : 'Tambah Akun Guru Baru'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup form"
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  Nama Lengkap (beserta gelar)
                </span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.fullName}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      fullName: nextName,
                      ...(!editing && !usernameEditedManually
                        ? { username: suggestUsername(nextName, prev.school) }
                        : {}),
                    }));
                  }}
                  placeholder="Contoh: Ms. Dewi Lestari, S.Pd."
                  className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  Nama Panggilan (untuk sapaan Dito saat login)
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={form.nickname}
                  onChange={(e) => setForm((prev) => ({ ...prev, nickname: e.target.value }))}
                  placeholder={deriveNickname(form.fullName) || 'Contoh: Mr. Budi atau Ms. Dewi'}
                  className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
                <span className="block text-[10px] text-slate-500 mt-1">
                  Opsional. Jika dikosongkan, otomatis diambil dari nama depan guru (tanpa nama sekolah).
                </span>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Asal Sekolah</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.school}
                  onChange={(e) => {
                    const nextSchool = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      school: nextSchool,
                      ...(!editing && !usernameEditedManually
                        ? { username: suggestUsername(prev.fullName, nextSchool) }
                        : {}),
                    }));
                  }}
                  placeholder="Contoh: SMPN 4 Jember"
                  className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-slate-700">
                  Email Google Guru (Opsional — untuk sinkron semua perangkat)
                </span>
                <input
                  type="email"
                  maxLength={180}
                  value={form.googleEmail}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, googleEmail: e.target.value.toLowerCase() }))
                  }
                  placeholder="Contoh: guru@smp.belajar.id atau nama@gmail.com"
                  className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
                <span className="block text-[10px] text-slate-500 mt-1">
                  Jika diisi, guru dapat masuk via Google &amp; seluruh arsipnya otomatis tersinkron di semua perangkat.
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Username Login</span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={40}
                    value={form.username}
                    onChange={(e) => {
                      setUsernameEditedManually(true);
                      setForm((prev) => ({ ...prev, username: e.target.value.toLowerCase() }));
                    }}
                    placeholder="dewi_smpn4"
                    className="mt-1.5 w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                  />
                  <span className="block text-[10px] text-slate-500 mt-1">
                    Huruf kecil, angka, titik, garis bawah, atau strip.
                  </span>
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">
                    Password Login
                  </span>
                  <div className="relative mt-1.5">
                    <input
                      type={showTeacherPass ? 'text' : 'password'}
                      required={!editing}
                      minLength={editing ? undefined : 1}
                      maxLength={128}
                      autoComplete="off"
                      value={form.password}
                      onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                      placeholder={editing ? 'Isi password guru' : 'Contoh: 123 atau inggris25'}
                      className="w-full px-3.5 py-2 pr-9 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTeacherPass((v) => !v)}
                      aria-label={showTeacherPass ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showTeacherPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <span className="block text-[10px] text-slate-500 mt-1">
                    {editing ? 'Ubah langsung bila ingin mengganti password guru.' : 'Bisa pakai kode sederhana seperti 123, 456, dsb.'}
                  </span>
                </label>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                  className="w-4 h-4 rounded border-slate-300 text-[#0f1f4b] focus:ring-[#0f1f4b]"
                />
                <span className="text-xs font-medium text-slate-700">
                  Akun aktif (dapat digunakan untuk login ke DITO)
                </span>
              </label>

              {/* Live Mascot Greeting Preview */}
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-center gap-3">
                <img
                  src={MASCOT_IMAGE_URL}
                  alt="Preview Dito"
                  className="w-12 h-12 rounded-lg bg-white p-1 border border-amber-200 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                    Pratinjau Sapaan Dito saat Login
                  </div>
                  <p className="text-xs font-medium text-[#0c1a3f] leading-relaxed mt-0.5">
                    &ldquo;{previewGreetingText}&rdquo;
                  </p>
                </div>
              </div>

              {formError && (
                <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-70 cursor-pointer"
                >
                  {formSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />}
                  {editing ? 'Simpan Perubahan' : 'Simpan Akun Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Hapus Akun Guru?</h3>
                <p className="text-sm text-slate-600 mt-1">
                  Akun <span className="font-semibold text-slate-900">{deleteTarget.fullName}</span> ({deleteTarget.username}) dari {deleteTarget.school} akan dihapus dan tidak dapat login kembali.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-70 cursor-pointer"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Ya, Hapus Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Admin Password Modal */}
      {changePassOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#0c1a3f] px-5 py-4 text-white flex items-center justify-between">
              <h3 className="text-base font-bold">Ubah Password Admin</h3>
              <button
                type="button"
                onClick={() => setChangePassOpen(false)}
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleChangeAdminPassword} className="p-5 space-y-4">
              {(!isCloudMode || configured) && (
                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Password Admin Saat Ini</span>
                  <input
                    type="password"
                    required
                    value={currAdminPass}
                    onChange={(e) => setCurrAdminPass(e.target.value)}
                    className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                  />
                </label>
              )}
              {isCloudMode && !configured && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
                  Belum ada password admin cloud yang tersimpan. Buat password baru sekarang agar tersinkron di semua perangkat.
                </div>
              )}
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Password Baru (min. 4 karakter)</span>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-700">Konfirmasi Password Baru</span>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={confirmNewAdminPass}
                  onChange={(e) => setConfirmNewAdminPass(e.target.value)}
                  className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                />
              </label>
              {changePassError && (
                <div className="flex items-start gap-2 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{changePassError}</span>
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setChangePassOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={changePassSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0f1f4b] text-white hover:bg-[#19306e] disabled:opacity-70 cursor-pointer"
                >
                  {changePassSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />}
                  Simpan Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
