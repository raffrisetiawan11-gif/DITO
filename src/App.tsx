import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Building2, CheckCircle2, LogOut, Loader2 } from 'lucide-react';
import type {
  AnalysisDataset,
  AppBackupPayload,
  CoverConfig,
  NavRoute,
  RubricRecord,
  SavedDocument,
  SchoolProfile,
} from './types';
import {
  DEFAULT_COVER,
  DEFAULT_PROFILE,
  SAMPLE_ANALYSIS_DATASET,
  createBackupPayload,
  loadJson,
  saveJson,
} from './utils/storage';
import { downloadJsonFile } from './utils/exporters';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { SchoolProfileView } from './components/SchoolProfileView';
import { CoverGeneratorView } from './components/CoverGeneratorView';
import { PerangkatGeneratorView } from './components/PerangkatGeneratorView';
import { ModulAjarView } from './components/ModulAjarView';
import { LkpdGeneratorView } from './components/LkpdGeneratorView';
import { SoalGeneratorView } from './components/SoalGeneratorView';
import { ItemAnalysisView } from './components/ItemAnalysisView';
import { PenunjangView } from './components/PenunjangView';
import { ArchiveView } from './components/ArchiveView';
import { LoginView } from './components/LoginView';
import { WelcomeMascotOverlay } from './components/WelcomeMascotOverlay';
import { MasterDataView } from './components/MasterDataView';
import { PromptGeneratorView } from './components/PromptGeneratorView';
import { InteractiveGameBuilderView } from './components/InteractiveGameBuilderView';
import type { TeacherAccount } from './utils/teachersData';
import {
  fetchTeacherWorkspace,
  logoutAdmin,
  logoutTeacher,
  saveTeacherWorkspace,
  type TeacherWorkspacePayload,
} from './utils/authApi';

const ADMIN_ACCOUNT_PROFILE: TeacherAccount = {
  id: 'admin_workspace',
  username: 'admin',
  fullName: 'Administrator DITO',
  nickname: 'Admin',
  school: 'MGMP Bahasa Inggris',
  isActive: true,
};

function getTeacherCacheKey(teacherId: string): string {
  return `dito_ws_${teacherId}_v1`;
}

function buildDefaultProfileForTeacher(teacher?: TeacherAccount | null): SchoolProfile {
  if (!teacher) return DEFAULT_PROFILE;
  return {
    ...DEFAULT_PROFILE,
    namaGuru: teacher.fullName || DEFAULT_PROFILE.namaGuru,
    namaSekolah: teacher.school || DEFAULT_PROFILE.namaSekolah,
  };
}

const ROUTE_TITLES: Record<NavRoute, string> = {
  dashboard: 'Beranda',
  profil: 'Profil & Kop Surat',
  cover: 'Cover Perangkat Ajar',
  perangkat: 'CP, ATP, Prota, Promes & KKTP',
  modul: 'Modul Ajar',
  lkpd: 'Materi Ajar & LKPD',
  soal: 'Soal & Kisi-Kisi',
  analisis: 'Analisis Butir Soal & Nilai',
  penunjang: 'Rubrik & Vocabulary Bank',
  arsip: 'Arsip Dokumen & Backup',
  prompt: 'Generator Prompt Gemini',
  game: 'Interactive Game Builder',
  'master-data': 'Master Data Guru (Admin)',
};

export default function App() {
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [profile, setProfile] = useState<SchoolProfile>(DEFAULT_PROFILE);
  const [coverConfig, setCoverConfig] = useState<CoverConfig>(DEFAULT_COVER);
  const [documents, setDocuments] = useState<SavedDocument[]>([]);
  const [analysisDataset, setAnalysisDataset] = useState<AnalysisDataset>(SAMPLE_ANALYSIS_DATASET);
  const [rubricRecords, setRubricRecords] = useState<RubricRecord[]>([]);

  // Auth sessions kept strictly in React memory (never persisted in localStorage/sessionStorage)
  const [userRole, setUserRole] = useState<'teacher' | 'admin' | null>(null);
  const [authToken, setAuthToken] = useState<string>('');
  const [adminToken, setAdminToken] = useState<string>('');
  const [activeTeacher, setActiveTeacher] = useState<TeacherAccount | null>(null);
  const [workspaceReadyForId, setWorkspaceReadyForId] = useState<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [previewTeacher, setPreviewTeacher] = useState<TeacherAccount | null>(null);

  const isAdmin = userRole === 'admin';
  const activeToken = isAdmin ? adminToken : authToken;

  const [activeDoc, setActiveDoc] = useState<SavedDocument | null>(null);
  const [toast, setToast] = useState<string>('');

  const loadSeqRef = useRef(0);
  const saveTimerRef = useRef<number | null>(null);
  const latestWorkspaceRef = useRef<TeacherWorkspacePayload | null>(null);

  // Clear legacy localStorage active teacher key if present
  useEffect(() => {
    try {
      localStorage.removeItem('engliprep_mgmp_active_teacher_v1');
    } catch {
      // Ignore storage access errors
    }
  }, []);

  // Keep latest workspace snapshot for reliable flushes (e.g. instant logout)
  useEffect(() => {
    if (activeTeacher && workspaceReadyForId === activeTeacher.id) {
      latestWorkspaceRef.current = {
        profile: profile as unknown as Record<string, unknown>,
        coverConfig: coverConfig as unknown as Record<string, unknown>,
        documents,
        analysisDataset: analysisDataset as unknown as Record<string, unknown>,
        rubricRecords,
      };
    }
  }, [activeTeacher, workspaceReadyForId, profile, coverConfig, documents, analysisDataset, rubricRecords]);

  const clearPendingSaveTimer = () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  };

  const persistWorkspaceNow = useCallback(
    (teacherId: string, token: string, payload: TeacherWorkspacePayload) => {
      saveJson(getTeacherCacheKey(teacherId), payload);
      if (token) {
        void saveTeacherWorkspace(token, payload).catch(() => {
          // Keep teacher-scoped local cache even if network briefly fails
        });
      }
    },
    [],
  );

  // Auto-save per-account workspace strictly when loaded for the active account
  useEffect(() => {
    if (!activeTeacher || !activeToken || workspaceReadyForId !== activeTeacher.id) {
      return;
    }
    const payload: TeacherWorkspacePayload = {
      profile: profile as unknown as Record<string, unknown>,
      coverConfig: coverConfig as unknown as Record<string, unknown>,
      documents,
      analysisDataset: analysisDataset as unknown as Record<string, unknown>,
      rubricRecords,
    };
    latestWorkspaceRef.current = payload;
    saveJson(getTeacherCacheKey(activeTeacher.id), payload);

    clearPendingSaveTimer();
    const currentToken = activeToken;
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void saveTeacherWorkspace(currentToken, payload).catch(() => {
        // Silent retry on next state update; cache is already updated
      });
    }, 400);

    return () => {
      clearPendingSaveTimer();
    };
  }, [activeTeacher, activeToken, workspaceReadyForId, profile, coverConfig, documents, analysisDataset, rubricRecords]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  const applyWorkspaceSnapshot = (
    teacher: TeacherAccount,
    ws: TeacherWorkspacePayload | null,
  ) => {
    const baseProfile = buildDefaultProfileForTeacher(teacher);
    if (!ws) {
      setProfile(baseProfile);
      setCoverConfig(DEFAULT_COVER);
      setDocuments([]);
      setAnalysisDataset(SAMPLE_ANALYSIS_DATASET);
      setRubricRecords([]);
      return;
    }
    const wsProfile = (ws.profile || {}) as Partial<SchoolProfile>;
    setProfile({ ...baseProfile, ...wsProfile });
    const wsCover = (ws.coverConfig || {}) as Partial<CoverConfig>;
    setCoverConfig({ ...DEFAULT_COVER, ...wsCover });
    setDocuments(Array.isArray(ws.documents) ? (ws.documents as SavedDocument[]) : []);
    const wsAnalysis = ws.analysisDataset as Partial<AnalysisDataset> | undefined;
    setAnalysisDataset(
      wsAnalysis && Array.isArray(wsAnalysis.items)
        ? (wsAnalysis as AnalysisDataset)
        : SAMPLE_ANALYSIS_DATASET,
    );
    setRubricRecords(Array.isArray(ws.rubricRecords) ? (ws.rubricRecords as RubricRecord[]) : []);
  };

  const flushUpdatedDocuments = (nextDocs: SavedDocument[]) => {
    if (!activeTeacher || !activeToken || workspaceReadyForId !== activeTeacher.id) return;
    const payload: TeacherWorkspacePayload = {
      profile: profile as unknown as Record<string, unknown>,
      coverConfig: coverConfig as unknown as Record<string, unknown>,
      documents: nextDocs,
      analysisDataset: analysisDataset as unknown as Record<string, unknown>,
      rubricRecords,
    };
    latestWorkspaceRef.current = payload;
    clearPendingSaveTimer();
    persistWorkspaceNow(activeTeacher.id, activeToken, payload);
  };

  const handleSaveDocument = (doc: SavedDocument) => {
    setDocuments((prev) => {
      const idx = prev.findIndex((d) => d.id === doc.id);
      let next: SavedDocument[];
      if (idx >= 0) {
        next = [...prev];
        next[idx] = { ...doc, createdAt: prev[idx].createdAt, updatedAt: new Date().toISOString() };
      } else {
        next = [doc, ...prev];
      }
      flushUpdatedDocuments(next);
      return next;
    });
  };

  const handleDeleteDocument = (id: string) => {
    setDocuments((prev) => {
      const next = prev.filter((d) => d.id !== id);
      flushUpdatedDocuments(next);
      return next;
    });
    if (activeDoc?.id === id) setActiveDoc(null);
    showToast('Dokumen dihapus dari arsip akun Anda.');
  };

  const handleDuplicateDocument = (doc: SavedDocument) => {
    const copy: SavedDocument = {
      ...doc,
      id: `${doc.category}_${Date.now()}`,
      title: `${doc.title} (Salinan)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setDocuments((prev) => {
      const next = [copy, ...prev];
      flushUpdatedDocuments(next);
      return next;
    });
    showToast('Dokumen berhasil digandakan.');
  };

  const handleOpenDocument = (doc: SavedDocument) => {
    setActiveDoc(doc);
    if (doc.category === 'vocab') {
      setRoute('penunjang');
    } else {
      setRoute(doc.category);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExportBackup = () => {
    const payload = createBackupPayload(profile, coverConfig, documents, analysisDataset, rubricRecords);
    const slug = (activeTeacher?.username || profile.namaSekolah || 'guru')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    downloadJsonFile(`DITO_Backup_${slug}_${new Date().toISOString().slice(0, 10)}.json`, payload);
    showToast('File backup JSON akun berhasil diunduh.');
  };

  const handleImportBackup = async (file: File) => {
    const text = await file.text();
    const parsed = JSON.parse(text) as Partial<AppBackupPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
      throw new Error('Struktur file backup JSON tidak dikenali.');
    }
    const nextProfile: SchoolProfile = { ...DEFAULT_PROFILE, ...parsed.profile };
    const nextCover: CoverConfig = parsed.coverConfig ? { ...DEFAULT_COVER, ...parsed.coverConfig } : coverConfig;
    const nextDocs: SavedDocument[] = Array.isArray(parsed.documents) ? parsed.documents : documents;
    const nextAnalysis: AnalysisDataset =
      parsed.analysisDataset && Array.isArray(parsed.analysisDataset.items)
        ? parsed.analysisDataset
        : analysisDataset;
    const nextRubrics: RubricRecord[] = Array.isArray(parsed.rubricRecords) ? parsed.rubricRecords : rubricRecords;

    setProfile(nextProfile);
    setCoverConfig(nextCover);
    setDocuments(nextDocs);
    setAnalysisDataset(nextAnalysis);
    setRubricRecords(nextRubrics);

    if (activeTeacher && activeToken && workspaceReadyForId === activeTeacher.id) {
      const payload: TeacherWorkspacePayload = {
        profile: nextProfile as unknown as Record<string, unknown>,
        coverConfig: nextCover as unknown as Record<string, unknown>,
        documents: nextDocs,
        analysisDataset: nextAnalysis as unknown as Record<string, unknown>,
        rubricRecords: nextRubrics,
      };
      latestWorkspaceRef.current = payload;
      clearPendingSaveTimer();
      persistWorkspaceNow(activeTeacher.id, activeToken, payload);
    }
    showToast('Backup berhasil dipulihkan ke akun Anda.');
  };

  const handleNavigate = (next: NavRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadAccountWorkspace = (token: string, account: TeacherAccount, role: 'teacher' | 'admin') => {
    const seq = ++loadSeqRef.current;
    clearPendingSaveTimer();

    // Immediately clear previous account's in-memory state before loading new account
    setActiveDoc(null);
    setProfile(buildDefaultProfileForTeacher(account));
    setCoverConfig(DEFAULT_COVER);
    setDocuments([]);
    setAnalysisDataset(SAMPLE_ANALYSIS_DATASET);
    setRubricRecords([]);
    setWorkspaceReadyForId(null);
    latestWorkspaceRef.current = null;
    setLoadingWorkspace(true);

    setUserRole(role);
    if (role === 'admin') {
      setAdminToken(token);
      setAuthToken('');
    } else {
      setAuthToken(token);
      setAdminToken('');
    }
    setActiveTeacher(account);
    setRoute('dashboard');
    setShowWelcome(true);

    void (async () => {
      try {
        const remote = await fetchTeacherWorkspace(token);
        if (loadSeqRef.current !== seq) return;
        if (remote) {
          applyWorkspaceSnapshot(account, remote);
        } else {
          const cached = loadJson<TeacherWorkspacePayload | null>(
            getTeacherCacheKey(account.id),
            null,
          );
          applyWorkspaceSnapshot(account, cached);
        }
      } catch {
        if (loadSeqRef.current !== seq) return;
        const cached = loadJson<TeacherWorkspacePayload | null>(
          getTeacherCacheKey(account.id),
          null,
        );
        applyWorkspaceSnapshot(account, cached);
      } finally {
        if (loadSeqRef.current === seq) {
          setWorkspaceReadyForId(account.id);
          setLoadingWorkspace(false);
        }
      }
    })();
  };

  const handleLoginSuccess = (token: string, teacher: TeacherAccount) => {
    loadAccountWorkspace(token, teacher, 'teacher');
  };

  const handleAdminLoginSuccess = (token: string) => {
    loadAccountWorkspace(token, ADMIN_ACCOUNT_PROFILE, 'admin');
  };

  const handleCloseWelcome = useCallback(() => {
    setShowWelcome(false);
  }, []);

  const handleClosePreview = useCallback(() => {
    setPreviewTeacher(null);
  }, []);

  const handleLogout = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    // Flush latest changes for active account before invalidating its session token
    clearPendingSaveTimer();
    const roleSnapshot = userRole;
    const tokenSnapshot = roleSnapshot === 'admin' ? adminToken : authToken;
    const accountSnapshot = activeTeacher;
    const wsSnapshot = latestWorkspaceRef.current;

    const doRemoteLogout = () => {
      if (roleSnapshot === 'admin' && tokenSnapshot) {
        void logoutAdmin(tokenSnapshot);
      } else if (roleSnapshot === 'teacher' && tokenSnapshot) {
        void logoutTeacher(tokenSnapshot);
      }
    };

    if (accountSnapshot && tokenSnapshot && wsSnapshot && workspaceReadyForId === accountSnapshot.id) {
      saveJson(getTeacherCacheKey(accountSnapshot.id), wsSnapshot);
      void saveTeacherWorkspace(tokenSnapshot, wsSnapshot)
        .catch(() => {})
        .finally(doRemoteLogout);
    } else {
      doRemoteLogout();
    }

    loadSeqRef.current += 1;
    latestWorkspaceRef.current = null;
    setWorkspaceReadyForId(null);
    setLoadingWorkspace(false);
    setActiveDoc(null);
    setProfile(DEFAULT_PROFILE);
    setCoverConfig(DEFAULT_COVER);
    setDocuments([]);
    setAnalysisDataset(SAMPLE_ANALYSIS_DATASET);
    setRubricRecords([]);

    setShowWelcome(false);
    setPreviewTeacher(null);
    setUserRole(null);
    setAuthToken('');
    setAdminToken('');
    setActiveTeacher(null);
    setMobileOpen(false);
  };

  if (!activeTeacher) {
    return (
      <LoginView
        onLoginSuccess={handleLoginSuccess}
        onAdminLoginSuccess={handleAdminLoginSuccess}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        active={route}
        onSelect={handleNavigate}
        profile={profile}
        activeTeacher={activeTeacher}
        isAdmin={isAdmin}
        onLogout={handleLogout}
        docCount={documents.length}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Contextual Top Bar */}
        <header className="no-print sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden p-1.5 -ml-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-semibold text-[#0f1f4b] whitespace-nowrap shrink-0">
                DITO
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-semibold text-slate-900 truncate whitespace-nowrap">
                {ROUTE_TITLES[route]}
              </span>
              {isAdmin && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-800 text-[10px] font-bold uppercase tracking-wider shrink-0">
                  Admin
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate('profil')}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap max-w-[200px]"
              title="Ubah Profil & Kop Surat Sekolah"
            >
              <Building2 className="w-3.5 h-3.5 text-[#0f1f4b] shrink-0" />
              <span className="truncate">{profile.namaSekolah || 'Atur Sekolah'}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-slate-700 border border-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors cursor-pointer whitespace-nowrap"
              title="Keluar & ganti akun guru"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main
          key={activeTeacher.id}
          className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8"
        >
          {loadingWorkspace ? (
            <div className="min-h-[280px] flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-6 h-6 animate-spin text-[#0f1f4b]" />
              <p className="text-sm font-medium">Memuat arsip &amp; perangkat ajar akun Anda...</p>
            </div>
          ) : (
            <>
              {route === 'dashboard' && (
            <DashboardView
              profile={profile}
              activeTeacher={activeTeacher}
              isAdmin={isAdmin}
              onLogout={handleLogout}
              documents={documents}
              onNavigate={handleNavigate}
              onOpenDocument={handleOpenDocument}
              onDeleteDocument={handleDeleteDocument}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
            />
          )}

          {route === 'profil' && (
            <SchoolProfileView
              profile={profile}
              onChange={setProfile}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetProfile={() => {
                setProfile(DEFAULT_PROFILE);
                showToast('Profil dikembalikan ke contoh default.');
              }}
            />
          )}

          {route === 'cover' && (
            <CoverGeneratorView
              profile={profile}
              config={coverConfig}
              onChange={setCoverConfig}
            />
          )}

          {route === 'perangkat' && (
            <PerangkatGeneratorView
              profile={profile}
              initialDoc={activeDoc?.category === 'perangkat' ? activeDoc : null}
              onSaveDocument={handleSaveDocument}
            />
          )}

          {route === 'modul' && (
            <ModulAjarView
              profile={profile}
              documents={documents}
              initialDoc={activeDoc?.category === 'modul' ? activeDoc : null}
              onSaveDocument={handleSaveDocument}
            />
          )}

          {route === 'lkpd' && (
            <LkpdGeneratorView
              profile={profile}
              documents={documents}
              initialDoc={activeDoc?.category === 'lkpd' ? activeDoc : null}
              onSaveDocument={handleSaveDocument}
            />
          )}

          {route === 'soal' && (
            <SoalGeneratorView
              profile={profile}
              documents={documents}
              initialDoc={activeDoc?.category === 'soal' ? activeDoc : null}
              onSaveDocument={handleSaveDocument}
            />
          )}

          {route === 'analisis' && (
            <ItemAnalysisView
              profile={profile}
              dataset={analysisDataset}
              onChange={setAnalysisDataset}
            />
          )}

          {route === 'penunjang' && (
            <PenunjangView
              profile={profile}
              records={rubricRecords}
              onChangeRecords={setRubricRecords}
              initialVocabDoc={activeDoc?.category === 'vocab' ? activeDoc : null}
              onSaveDocument={handleSaveDocument}
            />
          )}

          {route === 'prompt' && (
            <PromptGeneratorView
              profile={profile}
              documents={documents}
              initialDoc={activeDoc?.category === 'prompt' ? activeDoc : null}
              onSaveDocument={handleSaveDocument}
            />
          )}

          {route === 'game' && (
            <InteractiveGameBuilderView
              activeTeacher={activeTeacher}
              documents={documents}
              initialDoc={activeDoc?.category === 'game' ? activeDoc : null}
              onSaveDocument={handleSaveDocument}
              onDeleteDocument={handleDeleteDocument}
            />
          )}

          {route === 'arsip' && (
            <ArchiveView
              documents={documents}
              onOpen={handleOpenDocument}
              onDuplicate={handleDuplicateDocument}
              onDelete={handleDeleteDocument}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
            />
          )}

          {route === 'master-data' && isAdmin && (
            <MasterDataView
              adminToken={adminToken}
              onAdminTokenChange={setAdminToken}
              activeTeacher={activeTeacher}
              onActiveTeacherUpdated={() => {}}
              onPreviewTeacher={(teacher) => setPreviewTeacher(teacher)}
            />
          )}
            </>
          )}
        </main>
      </div>

      {/* Welcome Mascot Overlay with English Speech Bubble & TTS */}
      {showWelcome && activeTeacher && (
        <WelcomeMascotOverlay
          teacher={activeTeacher}
          onContinue={handleCloseWelcome}
        />
      )}

      {/* Admin Preview of Dito Greeting Overlay */}
      {previewTeacher && (
        <WelcomeMascotOverlay
          teacher={previewTeacher}
          mode="preview"
          onContinue={handleClosePreview}
        />
      )}

      {/* Quiet Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0c1a3f] text-white text-xs font-medium shadow-lg border border-amber-300/30">
          <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
