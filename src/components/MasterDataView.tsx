import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Volume2,
  CheckCircle2,
  AlertCircle,
  Users,
  UserCheck,
  UserX,
  X,
  Loader2,
  ArrowLeft,
  Copy,
  Check,
  RefreshCw,
  CloudCheck,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  User,
} from 'lucide-react';
import {
  MASCOT_IMAGE_URL,
  buildWelcomeGreeting,
  deriveNickname,
  getGreetingName,
  type TeacherAccount,
} from '../utils/teachersData';
import {
  deleteCloudTeacherAdmin,
  fetchCloudTeachersAdmin,
  saveCloudTeacherAdmin,
  subscribeCloudTeachersAdmin,
} from '../utils/cloudStore';
import {
  formatFriendlyAuthError,
  formatFriendlyFirestoreError,
  normalizeIdentifierToEmail,
  provisionTeacherLoginByAdmin,
} from '../lib/firebase';

interface MasterDataViewProps {
  activeTeacher: TeacherAccount | null;
  onActiveTeacherUpdated: (teacher: TeacherAccount) => void;
  onPreviewTeacher: (teacher: TeacherAccount) => void;
  onBackToLogin?: () => void;
}

interface TeacherFormState {
  id?: string;
  username: string;
  fullName: string;
  nickname: string;
  school: string;
  googleEmail: string;
  loginIdentifier: string;
  loginPassword: string;
  createLoginAccount: boolean;
  isActive: boolean;
}

const EMPTY_FORM: TeacherFormState = {
  username: '',
  fullName: '',
  nickname: '',
  school: '',
  googleEmail: '',
  loginIdentifier: '',
  loginPassword: '',
  createLoginAccount: true,
  isActive: true,
};

function suggestUsername(fullName: string, school: string, googleEmail?: string): string {
  const emailLocal = (googleEmail || '')
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  if (emailLocal.length >= 3) return emailLocal.slice(0, 40);
  const cleanName =
    fullName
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
  if (slug.length >= 3) return slug.slice(0, 40);
  return `guru_${Math.random().toString(36).slice(2, 8)}`;
}

function nowClock(): string {
  return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function MasterDataView({
  activeTeacher,
  onActiveTeacherUpdated,
  onPreviewTeacher,
  onBackToLogin,
}: MasterDataViewProps) {
  const [teachers, setTeachers] = useState<TeacherAccount[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [cloudError, setCloudError] = useState('');
  const [lastSyncClock, setLastSyncClock] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [copiedId, setCopiedId] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Add/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TeacherAccount | null>(null);
  const [form, setForm] = useState<TeacherFormState>(EMPTY_FORM);
  const [usernameEditedManually, setUsernameEditedManually] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [autoSaveMsg, setAutoSaveMsg] = useState('');
  const autoSaveBaselineRef = useRef('');
  const autoSaveTimerRef = useRef<number | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<TeacherAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  const flash = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  const loadTeachers = useCallback(async () => {
    setListLoading(true);
    setCloudError('');
    try {
      const list = await fetchCloudTeachersAdmin();
      setTeachers(list);
      setLastSyncClock(nowClock());
    } catch (err) {
      const msg = formatFriendlyFirestoreError(err);
      setCloudError(msg);
      flash('error', msg);
    } finally {
      setListLoading(false);
    }
  }, [flash]);

  // Real-time Cloud Firestore listener for teachers directory
  useEffect(() => {
    let active = true;
    setListLoading(true);
    setCloudError('');
    const unsubTeachers = subscribeCloudTeachersAdmin(
      (list) => {
        if (!active) return;
        setTeachers(list);
        setListLoading(false);
        setCloudError('');
        setLastSyncClock(nowClock());
      },
      (err) => {
        if (!active) return;
        setCloudError(formatFriendlyFirestoreError(err));
        setListLoading(false);
      },
    );
    return () => {
      active = false;
      unsubTeachers();
    };
  }, []);

  const openAddModal = () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowFormPassword(false);
    setUsernameEditedManually(false);
    setFormError('');
    setAutoSaveState('idle');
    setAutoSaveMsg('');
    autoSaveBaselineRef.current = '';
    setModalOpen(true);
  };

  const openEditModal = (teacher: TeacherAccount) => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setEditing(teacher);
    const hasLogin = Boolean(teacher.ownerUid);
    const initialForm: TeacherFormState = {
      id: teacher.id,
      username: teacher.username,
      fullName: teacher.fullName,
      nickname: teacher.nickname || '',
      school: teacher.school,
      googleEmail: teacher.googleEmail || '',
      loginIdentifier: teacher.googleEmail || teacher.username || '',
      loginPassword: '',
      createLoginAccount: !hasLogin,
      isActive: teacher.isActive,
    };
    setForm(initialForm);
    setShowFormPassword(false);
    autoSaveBaselineRef.current = JSON.stringify({
      username: initialForm.username.trim().toLowerCase(),
      fullName: initialForm.fullName.trim(),
      nickname: initialForm.nickname.trim(),
      school: initialForm.school.trim(),
      googleEmail: initialForm.googleEmail.trim().toLowerCase(),
      isActive: initialForm.isActive,
    });
    setUsernameEditedManually(true);
    setFormError('');
    setAutoSaveState('idle');
    setAutoSaveMsg('');
    setModalOpen(true);
  };

  // Auto-save edits directly to Cloud Firestore when editing an existing teacher
  useEffect(() => {
    if (!modalOpen || !editing?.id) return;
    const username = form.username.trim().toLowerCase();
    const fullName = form.fullName.trim();
    const nickname = form.nickname.trim();
    const school = form.school.trim();
    const googleEmail = form.googleEmail.trim().toLowerCase();
    const snapshot = JSON.stringify({
      username,
      fullName,
      nickname,
      school,
      googleEmail,
      isActive: form.isActive,
    });
    if (!autoSaveBaselineRef.current || snapshot === autoSaveBaselineRef.current) return;
    if (
      fullName.length < 2 ||
      school.length < 2 ||
      !/^[a-z0-9._-]{3,40}$/.test(username) ||
      (googleEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(googleEmail))
    ) {
      return;
    }
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    setAutoSaveState('saving');
    setAutoSaveMsg('Menyimpan otomatis ke Cloud...');
    const targetId = editing.id;
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      void saveCloudTeacherAdmin({
        id: targetId,
        username,
        fullName,
        nickname,
        school,
        googleEmail,
        isActive: form.isActive,
      })
        .then((saved) => {
          autoSaveBaselineRef.current = snapshot;
          setTeachers((prev) => prev.map((t) => (t.id === saved.id ? saved : t)));
          if (activeTeacher && activeTeacher.id === saved.id && saved.isActive) {
            onActiveTeacherUpdated(saved);
          }
          setAutoSaveState('saved');
          setAutoSaveMsg(`Tersimpan otomatis ke Cloud ${nowClock()}`);
          setLastSyncClock(nowClock());
        })
        .catch((err) => {
          setAutoSaveState('error');
          setAutoSaveMsg(formatFriendlyFirestoreError(err));
        });
    }, 1200);
    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [
    modalOpen,
    editing?.id,
    form.username,
    form.fullName,
    form.nickname,
    form.school,
    form.googleEmail,
    form.isActive,
    activeTeacher,
    onActiveTeacherUpdated,
  ]);

  const handleCopyInvite = async (teacher: TeacherAccount) => {
    const loginId = teacher.googleEmail ? teacher.googleEmail : teacher.username;
    const text = `Akun DITO (Digital Teacher Organizer)\nNama: ${teacher.fullName}\nSekolah: ${teacher.school}\nUsername/Email Login: ${loginId}\nCara Masuk: Buka DITO → pilih tab "Akun Guru" → klik "Masuk" menggunakan Username/Email di atas beserta password yang diberikan Admin.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(teacher.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === teacher.id ? '' : prev)), 2000);
    } catch {
      flash('error', 'Gagal menyalin ke clipboard.');
    }
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const cleanFullName = form.fullName.trim();
    const cleanSchool = form.school.trim();
    if (cleanFullName.length < 2) {
      setFormError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (cleanSchool.length < 2) {
      setFormError('Asal sekolah minimal 2 karakter.');
      return;
    }

    const rawLoginId = (form.loginIdentifier || form.googleEmail || form.username).trim().toLowerCase();
    const shouldProvisionAuth =
      (!editing && form.createLoginAccount) ||
      (Boolean(editing && !editing.ownerUid) && form.createLoginAccount && form.loginPassword.length > 0);

    let normalizedLogin: ReturnType<typeof normalizeIdentifierToEmail> | null = null;
    if (rawLoginId) {
      try {
        normalizedLogin = normalizeIdentifierToEmail(rawLoginId);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Format username/email tidak valid.');
        return;
      }
    } else if (shouldProvisionAuth) {
      setFormError('Masukkan Username atau Email login untuk membuat akun guru.');
      return;
    }

    if (shouldProvisionAuth && form.loginPassword.length < 6) {
      setFormError('Password akun guru minimal 6 karakter.');
      return;
    }

    const derivedUsername = normalizedLogin
      ? normalizedLogin.displayIdentifier.split('@')[0].replace(/[^a-z0-9._-]/g, '_').slice(0, 40)
      : suggestUsername(cleanFullName, cleanSchool, form.googleEmail);
    const rawUsername = form.username.trim().toLowerCase();
    const cleanUsername = /^[a-z0-9._-]{3,40}$/.test(rawUsername)
      ? rawUsername
      : derivedUsername;
    const cleanEmail =
      normalizedLogin && !normalizedLogin.isSyntheticUsername
        ? normalizedLogin.email
        : form.googleEmail.trim().toLowerCase();

    setFormSubmitting(true);
    try {
      let linkedUid: string | undefined = editing?.ownerUid;
      let provisionedLoginId = '';
      let provisionedPassword = '';

      if (shouldProvisionAuth && normalizedLogin) {
        const created = await provisionTeacherLoginByAdmin(
          normalizedLogin.displayIdentifier,
          form.loginPassword,
          cleanFullName,
        );
        linkedUid = created.uid;
        provisionedLoginId = created.displayIdentifier;
        provisionedPassword = form.loginPassword;
      }

      const saved = await saveCloudTeacherAdmin({
        id: editing?.id,
        username: cleanUsername,
        fullName: cleanFullName,
        nickname: form.nickname.trim(),
        school: cleanSchool,
        googleEmail: cleanEmail,
        ownerUid: linkedUid,
        isActive: form.isActive,
      });

      setTeachers((prev) => {
        const exists = prev.some((t) => t.id === saved.id);
        const next = exists
          ? prev.map((t) => (t.id === saved.id ? saved : t))
          : [...prev, saved];
        return next.sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
      });
      if (activeTeacher && activeTeacher.id === saved.id && saved.isActive) {
        onActiveTeacherUpdated(saved);
      }
      setLastSyncClock(nowClock());

      if (provisionedLoginId && provisionedPassword) {
        const inviteText = `Akun DITO (Digital Teacher Organizer)\nNama: ${saved.fullName}\nSekolah: ${saved.school}\nUsername/Email Login: ${provisionedLoginId}\nPassword: ${provisionedPassword}\nCara Masuk: Buka DITO → tab Akun Guru → Masuk.`;
        try {
          await navigator.clipboard.writeText(inviteText);
        } catch {
          // Clipboard may be unavailable
        }
        flash(
          'success',
          `Akun login "${saved.fullName}" berhasil dibuat (Username/Email: ${provisionedLoginId}). Info login & password sudah disalin otomatis ke clipboard untuk dikirim ke guru.`,
        );
      } else {
        flash(
          'success',
          editing
            ? `Data "${saved.fullName}" berhasil diperbarui di Cloud Firestore.`
            : `Data guru "${saved.fullName}" berhasil ditambahkan ke Cloud Firestore.`,
        );
      }
      setModalOpen(false);
    } catch (err) {
      const msg =
        err instanceof Error && (err as { code?: string }).code?.startsWith('auth/')
          ? formatFriendlyAuthError(err)
          : formatFriendlyFirestoreError(err);
      setFormError(msg);
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleQuickToggleActive = async (teacher: TeacherAccount) => {
    try {
      const updated = await saveCloudTeacherAdmin({
        id: teacher.id,
        username: teacher.username,
        fullName: teacher.fullName,
        nickname: teacher.nickname || '',
        school: teacher.school,
        googleEmail: teacher.googleEmail || '',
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
      flash('error', formatFriendlyFirestoreError(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCloudTeacherAdmin(deleteTarget.id);
      setTeachers((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      flash('success', `Akun "${deleteTarget.fullName}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (err) {
      flash('error', formatFriendlyFirestoreError(err));
    } finally {
      setDeleting(false);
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
        (t.googleEmail || '').toLowerCase().includes(q) ||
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
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                Email / Password · Cloud
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1">
              Kelola daftar guru beserta email/username untuk referensi MGMP. Setiap guru dapat membuat akun &amp; menyimpan perangkat secara terpisah di Cloud Firestore.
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
          <button
            type="button"
            onClick={() => void loadTeachers()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
            title="Muat ulang data terbaru dari Cloud Firestore"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${listLoading ? 'animate-spin' : ''}`} />
            Segarkan Cloud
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

      {/* Cloud Sync Status Banner */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs border rounded-lg px-3.5 py-2.5 ${
          cloudError
            ? 'text-red-900 bg-red-50 border-red-200'
            : 'text-emerald-900 bg-emerald-50 border-emerald-200'
        }`}
      >
        <div className="flex items-start gap-2">
          {cloudError ? (
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
          ) : (
            <CloudCheck className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
          )}
          <span>
            {cloudError ? (
              <>
                <strong>Sinkronisasi Cloud bermasalah:</strong> {cloudError}
              </>
            ) : (
              <>
                <strong>Cloud Firestore Aktif (Real-Time):</strong> Semua data akun guru dan status aktif <strong>tersimpan otomatis &amp; langsung terbaca di semua perangkat</strong>.
              </>
            )}
          </span>
        </div>
        {!cloudError && lastSyncClock && (
          <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap shrink-0">
            Tersinkron {lastSyncClock}
          </span>
        )}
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
              placeholder="Cari nama guru, email, atau asal sekolah..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
            />
          </div>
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

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-3 px-4 w-12">No</th>
                <th className="py-3 px-4">Nama Lengkap (Sapaan Login)</th>
                <th className="py-3 px-4">Asal Sekolah</th>
                <th className="py-3 px-4">Username / Email Login</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {listLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0f1f4b]" />
                      Memuat data guru dari Cloud...
                    </div>
                  </td>
                </tr>
              ) : filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-500">
                    {teachers.length === 0
                      ? 'Belum ada data guru. Klik "Tambah Guru Baru" untuk menambahkan data guru.'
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
                        <div className="flex flex-col items-start gap-1">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs px-2 py-1 rounded bg-slate-100 text-[#0f1f4b]">
                            {teacher.googleEmail ? (
                              <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                            ) : (
                              <User className="w-3 h-3 text-slate-500 shrink-0" />
                            )}
                            {teacher.googleEmail || teacher.username}
                          </span>
                          <span
                            className={`text-[10px] font-medium ${
                              teacher.ownerUid ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {teacher.ownerUid
                              ? 'Akun login aktif'
                              : 'Belum ada password (klik Edit)'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => void handleQuickToggleActive(teacher)}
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
                            onClick={() => void handleCopyInvite(teacher)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
                            title="Salin informasi akun untuk dibagikan ke guru"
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
                            title="Edit data guru"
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
                  {editing ? 'Edit Data Akun Guru' : 'Tambah Akun Guru Baru'}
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
              {/* Account Login Credentials Section */}
              <div className="rounded-xl border border-[#0f1f4b]/15 bg-slate-50/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0f1f4b]">
                    <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                    <span>Akun Login Guru (Username / Email &amp; Password)</span>
                  </div>
                  {editing?.ownerUid && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Login Aktif
                    </span>
                  )}
                </div>

                {editing?.ownerUid ? (
                  <div className="space-y-2 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">ID Login:</span>
                      <span className="font-mono font-semibold text-[#0f1f4b]">
                        {editing.googleEmail || editing.username}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      Password akun ini dikelola aman oleh Firebase Authentication sehingga tidak dapat dilihat ulang. Jika guru lupa password (dan memakai email aktif), guru dapat memakai menu <strong>Lupa password?</strong> di halaman login.
                    </p>
                  </div>
                ) : (
                  <>
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={form.createLoginAccount}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, createLoginAccount: e.target.checked }))
                        }
                        className="w-4 h-4 rounded border-slate-300 text-[#0f1f4b] focus:ring-[#0f1f4b]"
                      />
                      <span className="text-xs font-medium text-slate-800">
                        {editing
                          ? 'Aktifkan akun login (Username/Email & Password) untuk guru ini'
                          : 'Langsung buatkan Username/Email & Password agar guru bisa login'}
                      </span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs font-semibold text-slate-700">
                          Username atau Email Login
                        </span>
                        <input
                          type="text"
                          required={form.createLoginAccount}
                          maxLength={180}
                          value={form.loginIdentifier}
                          onChange={(e) => {
                            const nextVal = e.target.value.toLowerCase();
                            const isEmail = nextVal.includes('@');
                            setForm((prev) => ({
                              ...prev,
                              loginIdentifier: nextVal,
                              googleEmail: isEmail ? nextVal : prev.googleEmail,
                              ...(!editing && !usernameEditedManually && nextVal.trim()
                                ? {
                                    username: nextVal
                                      .split('@')[0]
                                      .replace(/[^a-z0-9._-]/g, '_')
                                      .slice(0, 40),
                                  }
                                : {}),
                            }));
                          }}
                          placeholder="budi.santoso atau budi@smp.sch.id"
                          className="mt-1 w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                        />
                        <span className="block text-[10px] text-slate-500 mt-1">
                          Boleh pakai username saja tanpa email (huruf kecil, angka, titik, _, -).
                        </span>
                      </label>

                      {form.createLoginAccount && (
                        <label className="block">
                          <span className="text-xs font-semibold text-slate-700">
                            Password Login (min. 6)
                          </span>
                          <div className="relative mt-1">
                            <input
                              type={showFormPassword ? 'text' : 'password'}
                              required={!editing}
                              minLength={6}
                              autoComplete="new-password"
                              value={form.loginPassword}
                              onChange={(e) =>
                                setForm((prev) => ({ ...prev, loginPassword: e.target.value }))
                              }
                              placeholder="Minimal 6 karakter"
                              className="w-full pl-3 pr-9 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowFormPassword((prev) => !prev)}
                              aria-label={showFormPassword ? 'Sembunyikan password' : 'Lihat password'}
                              className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                            >
                              {showFormPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                          <span className="block text-[10px] text-slate-500 mt-1">
                            Otomatis disalin ke clipboard setelah disimpan agar mudah dikirim ke guru.
                          </span>
                        </label>
                      )}
                    </div>
                  </>
                )}
              </div>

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
                        ? { username: suggestUsername(nextName, prev.school, prev.googleEmail) }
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
                  Opsional. Jika dikosongkan, otomatis diambil dari nama depan guru.
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                          ? { username: suggestUsername(prev.fullName, nextSchool, prev.googleEmail) }
                          : {}),
                      }));
                    }}
                    placeholder="Contoh: SMPN 4 Jember"
                    className="mt-1.5 w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-700">Kode / ID Guru</span>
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
                    placeholder="otomatis dari email"
                    className="mt-1.5 w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f1f4b]/20 focus:border-[#0f1f4b]"
                  />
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
                  Akun aktif (diizinkan masuk ke DITO)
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

              {editing && (
                <div
                  className={`flex items-center gap-2 text-[11px] rounded-lg px-3 py-2 border ${
                    autoSaveState === 'error'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : autoSaveState === 'saving'
                        ? 'bg-blue-50 border-blue-200 text-blue-700'
                        : autoSaveState === 'saved'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  {autoSaveState === 'saving' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : autoSaveState === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <CloudCheck className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {autoSaveMsg || 'Setiap perubahan otomatis tersimpan ke Cloud Firestore.'}
                  </span>
                </div>
              )}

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
                  Tutup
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
                  Data <span className="font-semibold text-slate-900">{deleteTarget.fullName}</span>
                  {deleteTarget.googleEmail ? ` (${deleteTarget.googleEmail})` : ''} dari {deleteTarget.school} akan dihapus dari Master Data Guru.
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
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-70 cursor-pointer"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Ya, Hapus Akun
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
