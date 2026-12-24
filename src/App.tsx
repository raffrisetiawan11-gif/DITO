import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Building2, CheckCircle2, LogOut, Loader2, Save, CloudCheck, HardDrive, Users } from 'lucide-react';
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
import { PerangkatGeneratorView } from './components/PerangkatGeneratorView';
import { ModulAjarView } from './components/ModulAjarView';
import { SoalGeneratorView } from './components/SoalGeneratorView';
import { ItemAnalysisView } from './components/ItemAnalysisView';
import { ArchiveView } from './components/ArchiveView';
import { LoginView } from './components/LoginView';
import { WelcomeMascotOverlay } from './components/WelcomeMascotOverlay';
import { MasterDataView } from './components/MasterDataView';
import { InteractiveGameBuilderView } from './components/InteractiveGameBuilderView';
import type { TeacherAccount } from './utils/teachersData';
import {
  fetchTeacherWorkspace,
  logoutAdmin,
  logoutTeacher,
  saveTeacherWorkspace,
  type TeacherWorkspacePayload,
} from './utils/authApi';
import { dispatchForceSave } from './utils/useAutoSave';
import {
  checkIsFirebaseAdmin,
  formatFriendlyFirestoreError,
  signOutFirebase,
  subscribeToAuthState,
} from './lib/firebase';
import {
  deleteCloudDocument,
  fetchCloudWorkspace,
  findLinkedTeacherForUser,
  saveCloudWorkspaceCore,
  subscribeCloudDocuments,
  subscribeCloudWorkspaceCore,
  upsertCloudDocument,
} from './utils/cloudStore';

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
  cover: 'CP, ATP, Prota, Cover & KKTP',
  perangkat: 'CP, ATP, Prota, Cover & KKTP',
  modul: 'Modul Ajar',
  lkpd: 'Soal, Kisi-Kisi & LKPD',
  soal: 'Soal, Kisi-Kisi & LKPD',
  analisis: 'Analisis Butir Soal & Nilai',
  penunjang: 'Beranda',
  arsip: 'Arsip Dokumen & Backup',
  prompt: 'Modul Ajar',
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
  const [cloudUserUid, setCloudUserUid] = useState<string>('');
  const [activeTeacher, setActiveTeacher] = useState<TeacherAccount | null>(null);
  const [workspaceReadyForId, setWorkspaceReadyForId] = useState<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [previewTeacher, setPreviewTeacher] = useState<TeacherAccount | null>(null);

  const isAdmin = userRole === 'admin';
  const isCloudSession = Boolean(cloudUserUid);
  const activeToken = isAdmin ? adminToken : authToken;

  const [activeDoc, setActiveDoc] = useState<SavedDocument | null>(null);
  const [toast, setToast] = useState<string>('');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'local' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string>('');
  const [lastSavedTime, setLastSavedTime] = useState<string>('');
  const [restoringSession, setRestoringSession] = useState(true);

  const loadSeqRef = useRef(0);
  const saveTimerRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);
  const authRestoredRef = useRef(false);
  const latestWorkspaceRef = useRef<TeacherWorkspacePayload | null>(null);
  const lastSavedSnapshotRef = useRef<string>('');
  const toastTimerRef = useRef<number | null>(null);

  const formatSaveClock = () =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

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
    async (
      teacherId: string,
      token: string,
      payload: TeacherWorkspacePayload,
      options?: { keepalive?: boolean; silent?: boolean; cloudUid?: string; role?: 'admin' | 'teacher' },
    ): Promise<boolean> => {
      const serialized = JSON.stringify(payload);
      saveJson(getTeacherCacheKey(teacherId), payload);
      const targetCloudUid = options?.cloudUid ?? cloudUserUid;
      const targetRole = options?.role ?? (userRole === 'admin' ? 'admin' : 'teacher');
      if (targetCloudUid) {
        if (!options?.silent) setSaveStatus('saving');
        isSavingRef.current = true;
        try {
          await saveCloudWorkspaceCore(teacherId, targetCloudUid, targetRole, {
            profile: payload.profile,
            coverConfig: payload.coverConfig,
            analysisDataset: payload.analysisDataset,
            rubricRecords: payload.rubricRecords,
          });
          lastSavedSnapshotRef.current = serialized;
          setSaveError('');
          setSaveStatus('saved');
          setLastSavedTime(formatSaveClock());
          return true;
        } catch (err) {
          setSaveError(formatFriendlyFirestoreError(err));
          setSaveStatus('error');
          setLastSavedTime(formatSaveClock());
          return false;
        } finally {
          isSavingRef.current = false;
        }
      }
      if (!token) {
        setSaveStatus('local');
        setLastSavedTime(formatSaveClock());
        return false;
      }
      if (!options?.silent) setSaveStatus('saving');
      isSavingRef.current = true;
      try {
        await saveTeacherWorkspace(token, payload, { keepalive: options?.keepalive });
        lastSavedSnapshotRef.current = serialized;
        setSaveError('');
        setSaveStatus('saved');
        setLastSavedTime(formatSaveClock());
        return true;
      } catch {
        // Keep teacher-scoped local cache even if network briefly fails
        setSaveStatus('local');
        setLastSavedTime(formatSaveClock());
        return false;
      } finally {
        isSavingRef.current = false;
      }
    },
    [cloudUserUid, userRole],
  );

  // Auto-save per-account workspace strictly when loaded for the active account
  useEffect(() => {
    if (!activeTeacher || (!activeToken && !cloudUserUid) || workspaceReadyForId !== activeTeacher.id) {
      return;
    }
    const payload: TeacherWorkspacePayload = {
      profile: profile as unknown as Record<string, unknown>,
      coverConfig: coverConfig as unknown as Record<string, unknown>,
      documents,
      analysisDataset: analysisDataset as unknown as Record<string, unknown>,
      rubricRecords,
    };
    const serialized = JSON.stringify(payload);
    latestWorkspaceRef.current = payload;
    saveJson(getTeacherCacheKey(activeTeacher.id), payload);

    if (serialized === lastSavedSnapshotRef.current) {
      return;
    }

    setSaveStatus('saving');
    clearPendingSaveTimer();
    const currentToken = activeToken;
    const currentTeacherId = activeTeacher.id;
    const delay = cloudUserUid ? 1000 : 450;
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistWorkspaceNow(currentTeacherId, currentToken, payload);
    }, delay);

    return () => {
      clearPendingSaveTimer();
    };
  }, [activeTeacher, activeToken, cloudUserUid, workspaceReadyForId, profile, coverConfig, documents, analysisDataset, rubricRecords, persistWorkspaceNow]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast('');
    }, 2600);
  }, []);

  const handleManualSaveAll = useCallback(async () => {
    if (!activeTeacher || workspaceReadyForId !== activeTeacher.id) return;
    // Ask the active view to immediately flush any uncommitted local editor state
    dispatchForceSave();
    clearPendingSaveTimer();

    // Allow React state updates from listeners to enqueue, then persist latest snapshot
    window.setTimeout(() => {
      const latest = latestWorkspaceRef.current;
      if (!latest || !activeTeacher) return;
      void persistWorkspaceNow(activeTeacher.id, activeToken, latest).then((synced) => {
        showToast(
          synced
            ? 'Semua perubahan akun berhasil disimpan.'
            : 'Perubahan tersimpan di perangkat ini (menunggu koneksi server).',
        );
      });
    }, 30);
  }, [activeTeacher, activeToken, workspaceReadyForId, persistWorkspaceNow, showToast]);

  // Global Ctrl+S / Cmd+S shortcut to save everything immediately
  useEffect(() => {
    if (!activeTeacher) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleManualSaveAll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTeacher, handleManualSaveAll]);

  // Flush unsaved changes on tab close / refresh / hide (both local server & Cloud Firestore)
  useEffect(() => {
    if (!activeTeacher || (!activeToken && !cloudUserUid) || workspaceReadyForId !== activeTeacher.id) return;
    const targetRole = userRole === 'admin' ? 'admin' : 'teacher';
    const flushOnHide = () => {
      dispatchForceSave();
      const latest = latestWorkspaceRef.current;
      if (!latest) return;
      saveJson(getTeacherCacheKey(activeTeacher.id), latest);
      const serialized = JSON.stringify(latest);
      if (serialized !== lastSavedSnapshotRef.current || saveTimerRef.current !== null) {
        clearPendingSaveTimer();
        if (cloudUserUid) {
          void saveCloudWorkspaceCore(activeTeacher.id, cloudUserUid, targetRole, {
            profile: latest.profile,
            coverConfig: latest.coverConfig,
            analysisDataset: latest.analysisDataset,
            rubricRecords: latest.rubricRecords,
          })
            .then(() => {
              lastSavedSnapshotRef.current = serialized;
            })
            .catch(() => {});
        } else if (activeToken) {
          void saveTeacherWorkspace(activeToken, latest, { keepalive: true })
            .then(() => {
              lastSavedSnapshotRef.current = serialized;
            })
            .catch(() => {});
        }
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushOnHide();
    };
    window.addEventListener('pagehide', flushOnHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushOnHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [activeTeacher, activeToken, cloudUserUid, userRole, workspaceReadyForId]);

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
    if (!activeTeacher || (!activeToken && !cloudUserUid) || workspaceReadyForId !== activeTeacher.id) return;
    const payload: TeacherWorkspacePayload = {
      profile: profile as unknown as Record<string, unknown>,
      coverConfig: coverConfig as unknown as Record<string, unknown>,
      documents: nextDocs,
      analysisDataset: analysisDataset as unknown as Record<string, unknown>,
      rubricRecords,
    };
    latestWorkspaceRef.current = payload;
    clearPendingSaveTimer();
    void persistWorkspaceNow(activeTeacher.id, activeToken, payload);
  };

  const handleSaveDocument = (doc: SavedDocument) => {
    let savedCopy: SavedDocument = doc;
    setDocuments((prev) => {
      const idx = prev.findIndex((d) => d.id === doc.id);
      let next: SavedDocument[];
      if (idx >= 0) {
        savedCopy = { ...doc, createdAt: prev[idx].createdAt, updatedAt: new Date().toISOString() };
        next = [...prev];
        next[idx] = savedCopy;
      } else {
        savedCopy = { ...doc, updatedAt: new Date().toISOString() };
        next = [savedCopy, ...prev];
      }
      flushUpdatedDocuments(next);
      return next;
    });
    if (cloudUserUid && activeTeacher) {
      void upsertCloudDocument(activeTeacher.id, cloudUserUid, savedCopy)
        .then(() => {
          setSaveError('');
          setSaveStatus('saved');
          setLastSavedTime(formatSaveClock());
        })
        .catch((err) => {
          setSaveError(formatFriendlyFirestoreError(err));
          setSaveStatus('error');
        });
    }
  };

  const handleDeleteDocument = (id: string) => {
    setDocuments((prev) => {
      const next = prev.filter((d) => d.id !== id);
      flushUpdatedDocuments(next);
      return next;
    });
    if (cloudUserUid && activeTeacher) {
      void deleteCloudDocument(activeTeacher.id, id).catch(() => {});
    }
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
    if (cloudUserUid && activeTeacher) {
      void upsertCloudDocument(activeTeacher.id, cloudUserUid, copy).catch(() => {});
    }
    showToast('Dokumen berhasil digandakan.');
  };

  const handleOpenDocument = (doc: SavedDocument) => {
    setActiveDoc(doc);
    if (doc.category === 'vocab') {
      setRoute('arsip');
    } else if (doc.category === 'lkpd') {
      setRoute('lkpd');
    } else if (doc.category === 'prompt') {
      const promptJenis = (doc.data as { jenis?: string } | undefined)?.jenis;
      if (promptJenis === 'soal' || promptJenis === 'lkpd') {
        setRoute('soal');
      } else if (promptJenis === 'perangkat') {
        setRoute('perangkat');
      } else {
        setRoute('modul');
      }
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

    if (activeTeacher && (activeToken || cloudUserUid) && workspaceReadyForId === activeTeacher.id) {
      const payload: TeacherWorkspacePayload = {
        profile: nextProfile as unknown as Record<string, unknown>,
        coverConfig: nextCover as unknown as Record<string, unknown>,
        documents: nextDocs,
        analysisDataset: nextAnalysis as unknown as Record<string, unknown>,
        rubricRecords: nextRubrics,
      };
      latestWorkspaceRef.current = payload;
      clearPendingSaveTimer();
      void persistWorkspaceNow(activeTeacher.id, activeToken, payload);
      if (cloudUserUid) {
        void (async () => {
          for (const d of nextDocs.slice(0, 100)) {
            await upsertCloudDocument(activeTeacher.id, cloudUserUid, d);
          }
        })().catch(() => {});
      }
    }
    showToast('Backup berhasil dipulihkan ke akun Anda.');
  };

  const handleNavigate = (next: NavRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadAccountWorkspace = useCallback(
    (
      token: string,
      account: TeacherAccount,
      role: 'teacher' | 'admin',
      firebaseUid = '',
      options?: { showWelcomeOverlay?: boolean; initialRoute?: NavRoute },
    ) => {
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
      setSaveError('');
      latestWorkspaceRef.current = null;
      setLoadingWorkspace(true);

      setUserRole(role);
      setCloudUserUid(firebaseUid);
      if (role === 'admin') {
        setAdminToken(token);
        setAuthToken('');
      } else {
        setAuthToken(token);
        setAdminToken('');
      }
      setActiveTeacher(account);
      setRoute(options?.initialRoute ?? 'dashboard');
      setShowWelcome(options?.showWelcomeOverlay ?? true);

      void (async () => {
        try {
          const remote = firebaseUid
            ? await fetchCloudWorkspace(account.id, firebaseUid, role === 'admin')
            : await fetchTeacherWorkspace(token);
          if (loadSeqRef.current !== seq) return;
          if (remote) {
            applyWorkspaceSnapshot(account, remote);
            lastSavedSnapshotRef.current = JSON.stringify({
              profile: { ...buildDefaultProfileForTeacher(account), ...(remote.profile || {}) },
              coverConfig: { ...DEFAULT_COVER, ...(remote.coverConfig || {}) },
              documents: Array.isArray(remote.documents) ? remote.documents : [],
              analysisDataset:
                remote.analysisDataset && Array.isArray((remote.analysisDataset as Partial<AnalysisDataset>).items)
                  ? remote.analysisDataset
                  : SAMPLE_ANALYSIS_DATASET,
              rubricRecords: Array.isArray(remote.rubricRecords) ? remote.rubricRecords : [],
            });
            setSaveError('');
            setSaveStatus('saved');
            setLastSavedTime(formatSaveClock());
          } else {
            const cached = loadJson<TeacherWorkspacePayload | null>(
              getTeacherCacheKey(account.id),
              null,
            );
            applyWorkspaceSnapshot(account, cached);
            if (cached) {
              // Re-sync recovered local cache to Cloud Firestore or server
              if (firebaseUid) {
                void saveCloudWorkspaceCore(account.id, firebaseUid, role, {
                  profile: cached.profile,
                  coverConfig: cached.coverConfig,
                  analysisDataset: cached.analysisDataset,
                  rubricRecords: cached.rubricRecords,
                })
                  .then(async () => {
                    const docs = Array.isArray(cached.documents) ? (cached.documents as SavedDocument[]) : [];
                    for (const d of docs.slice(0, 50)) {
                      await upsertCloudDocument(account.id, firebaseUid, d);
                    }
                    if (loadSeqRef.current === seq) {
                      lastSavedSnapshotRef.current = JSON.stringify(cached);
                      setSaveError('');
                      setSaveStatus('saved');
                      setLastSavedTime(formatSaveClock());
                    }
                  })
                  .catch((err) => {
                    if (loadSeqRef.current === seq) {
                      setSaveError(formatFriendlyFirestoreError(err));
                      setSaveStatus('error');
                    }
                  });
              } else {
                void saveTeacherWorkspace(token, cached)
                  .then(() => {
                    if (loadSeqRef.current === seq) {
                      lastSavedSnapshotRef.current = JSON.stringify(cached);
                      setSaveStatus('saved');
                      setLastSavedTime(formatSaveClock());
                    }
                  })
                  .catch(() => {
                    if (loadSeqRef.current === seq) {
                      setSaveStatus('local');
                    }
                  });
              }
            } else {
              lastSavedSnapshotRef.current = '';
              setSaveStatus('idle');
            }
          }
        } catch (err) {
          if (loadSeqRef.current !== seq) return;
          const cached = loadJson<TeacherWorkspacePayload | null>(
            getTeacherCacheKey(account.id),
            null,
          );
          applyWorkspaceSnapshot(account, cached);
          if (firebaseUid) {
            setSaveError(formatFriendlyFirestoreError(err));
            setSaveStatus('error');
          } else {
            setSaveStatus(cached ? 'local' : 'idle');
          }
        } finally {
          if (loadSeqRef.current === seq) {
            setWorkspaceReadyForId(account.id);
            setLoadingWorkspace(false);
          }
        }
      })();
    },
    [],
  );

  // One-time automatic session restore on page load / refresh
  useEffect(() => {
    const unsub = subscribeToAuthState((user) => {
      if (authRestoredRef.current) return;
      authRestoredRef.current = true;
      if (!user) {
        setRestoringSession(false);
        return;
      }
      void (async () => {
        try {
          const isFbAdmin = await checkIsFirebaseAdmin();
          if (isFbAdmin) {
            loadAccountWorkspace(
              '',
              { ...ADMIN_ACCOUNT_PROFILE, fullName: user.displayName || ADMIN_ACCOUNT_PROFILE.fullName },
              'admin',
              user.uid,
              { showWelcomeOverlay: false },
            );
            return;
          }
          const linked = await findLinkedTeacherForUser(
            user.uid,
            user.email || '',
            Boolean(user.emailVerified),
          );
          if (linked && !linked.isActive) {
            await signOutFirebase();
            return;
          }
          const rawEmail = (user.email || '').toLowerCase();
          const isSynthetic = rawEmail.endsWith('@guru.dito.app');
          const cleanUsername = (rawEmail.split('@')[0] || 'guru').replace(/[^a-z0-9._-]/g, '_').slice(0, 40) || 'guru';
          const account: TeacherAccount = linked || {
            id: `user_${user.uid}`,
            username: cleanUsername,
            fullName: user.displayName || (isSynthetic ? cleanUsername : rawEmail) || 'Guru Bahasa Inggris',
            nickname: (user.displayName || '').split(' ')[0] || 'Teacher',
            school: 'SMP Bahasa Inggris',
            googleEmail: isSynthetic ? '' : rawEmail,
            ownerUid: user.uid,
            isActive: true,
          };
          loadAccountWorkspace('', account, 'teacher', user.uid, { showWelcomeOverlay: false });
        } catch {
          // Stay on login screen if session verification fails
        } finally {
          setRestoringSession(false);
        }
      })();
    });
    return () => unsub();
  }, [loadAccountWorkspace]);

  // Real-time cross-device sync for active Cloud Firestore workspace & documents
  useEffect(() => {
    if (!cloudUserUid || !activeTeacher || workspaceReadyForId !== activeTeacher.id) return;
    const workspaceId = activeTeacher.id;
    const adminMode = userRole === 'admin';
    const baseProfile = buildDefaultProfileForTeacher(activeTeacher);

    const unsubCore = subscribeCloudWorkspaceCore(
      workspaceId,
      (core) => {
        if (!core || saveTimerRef.current !== null || isSavingRef.current) return;
        const nextProfile = { ...baseProfile, ...(core.profile as Partial<SchoolProfile>) };
        const nextCover = { ...DEFAULT_COVER, ...(core.coverConfig as Partial<CoverConfig>) };
        const coreAnalysis = core.analysisDataset as Partial<AnalysisDataset> | undefined;
        const nextAnalysis =
          coreAnalysis && Array.isArray(coreAnalysis.items)
            ? (coreAnalysis as AnalysisDataset)
            : SAMPLE_ANALYSIS_DATASET;
        const nextRubrics = Array.isArray(core.rubricRecords)
          ? (core.rubricRecords as RubricRecord[])
          : [];
        setProfile(nextProfile);
        setCoverConfig(nextCover);
        setAnalysisDataset(nextAnalysis);
        setRubricRecords(nextRubrics);
        const currentDocs = latestWorkspaceRef.current?.documents || [];
        lastSavedSnapshotRef.current = JSON.stringify({
          profile: nextProfile,
          coverConfig: nextCover,
          documents: currentDocs,
          analysisDataset: nextAnalysis,
          rubricRecords: nextRubrics,
        });
        setSaveError('');
        setSaveStatus('saved');
        setLastSavedTime(formatSaveClock());
      },
      (err) => {
        setSaveError(formatFriendlyFirestoreError(err));
        setSaveStatus('error');
      },
    );

    const unsubDocs = subscribeCloudDocuments(
      workspaceId,
      cloudUserUid,
      adminMode,
      (docs) => {
        if (saveTimerRef.current !== null || isSavingRef.current) return;
        setDocuments(docs);
        if (latestWorkspaceRef.current) {
          lastSavedSnapshotRef.current = JSON.stringify({
            ...latestWorkspaceRef.current,
            documents: docs,
          });
        }
        setSaveError('');
        setSaveStatus('saved');
        setLastSavedTime(formatSaveClock());
      },
      (err) => {
        setSaveError(formatFriendlyFirestoreError(err));
        setSaveStatus('error');
      },
    );

    return () => {
      unsubCore();
      unsubDocs();
    };
  }, [cloudUserUid, activeTeacher, userRole, workspaceReadyForId]);

  const handleCloudTeacherLogin = (uid: string, teacher: TeacherAccount) => {
    loadAccountWorkspace('', teacher, 'teacher', uid);
  };

  const handleCloudAdminLogin = (
    uid: string,
    _email: string,
    displayName: string,
    openMasterData = false,
  ) => {
    loadAccountWorkspace(
      '',
      { ...ADMIN_ACCOUNT_PROFILE, fullName: displayName || ADMIN_ACCOUNT_PROFILE.fullName },
      'admin',
      uid,
      {
        showWelcomeOverlay: !openMasterData,
        initialRoute: openMasterData ? 'master-data' : 'dashboard',
      },
    );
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

    const cloudUidSnapshot = cloudUserUid;
    if (accountSnapshot && wsSnapshot && workspaceReadyForId === accountSnapshot.id) {
      saveJson(getTeacherCacheKey(accountSnapshot.id), wsSnapshot);
      if (cloudUidSnapshot) {
        void saveCloudWorkspaceCore(
          accountSnapshot.id,
          cloudUidSnapshot,
          roleSnapshot === 'admin' ? 'admin' : 'teacher',
          {
            profile: wsSnapshot.profile,
            coverConfig: wsSnapshot.coverConfig,
            analysisDataset: wsSnapshot.analysisDataset,
            rubricRecords: wsSnapshot.rubricRecords,
          },
        )
          .catch(() => {})
          .finally(() => {
            void signOutFirebase();
          });
      } else if (tokenSnapshot) {
        void saveTeacherWorkspace(tokenSnapshot, wsSnapshot)
          .catch(() => {})
          .finally(doRemoteLogout);
      } else {
        doRemoteLogout();
      }
    } else if (cloudUidSnapshot) {
      void signOutFirebase();
    } else {
      doRemoteLogout();
    }

    loadSeqRef.current += 1;
    latestWorkspaceRef.current = null;
    lastSavedSnapshotRef.current = '';
    setSaveStatus('idle');
    setSaveError('');
    setLastSavedTime('');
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
    setCloudUserUid('');
    setActiveTeacher(null);
    setMobileOpen(false);
  };

  if (restoringSession && !activeTeacher) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-center gap-3 text-slate-600 p-4">
        <Loader2 className="w-6 h-6 animate-spin text-[#0f1f4b]" />
        <p className="text-sm font-medium">Memulihkan sesi Cloud DITO...</p>
      </div>
    );
  }

  if (!activeTeacher) {
    return (
      <LoginView
        onCloudTeacherLogin={handleCloudTeacherLogin}
        onCloudAdminLogin={handleCloudAdminLogin}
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
            {saveStatus !== 'idle' && (
              <div
                className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border whitespace-nowrap ${
                  saveStatus === 'saving'
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : saveStatus === 'saved'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : saveStatus === 'error'
                        ? 'bg-red-50 border-red-200 text-red-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
                title={
                  saveStatus === 'saving'
                    ? 'Menyimpan perubahan otomatis...'
                    : saveStatus === 'saved'
                      ? isCloudSession
                        ? `Perubahan akun tersinkron otomatis ke Cloud Firestore (${lastSavedTime})`
                        : `Perubahan akun tersimpan otomatis ke server & perangkat (${lastSavedTime})`
                      : saveStatus === 'error'
                        ? saveError || 'Gagal menyinkronkan ke Cloud Firestore. Klik Simpan untuk mencoba lagi.'
                        : `Perubahan tersimpan di perangkat ini (${lastSavedTime})`
                }
              >
                {saveStatus === 'saving' ? (
                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                ) : saveStatus === 'saved' ? (
                  <CloudCheck className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <HardDrive className="w-3 h-3 shrink-0" />
                )}
                <span>
                  {saveStatus === 'saving'
                    ? isCloudSession ? 'Menyimpan Cloud...' : 'Menyimpan...'
                    : saveStatus === 'saved'
                      ? isCloudSession ? `Cloud ${lastSavedTime}` : `Tersimpan ${lastSavedTime}`
                      : saveStatus === 'error'
                        ? 'Gagal Cloud'
                        : `Tersimpan lokal ${lastSavedTime}`}
                </span>
              </div>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleNavigate('master-data')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  route === 'master-data'
                    ? 'bg-[#0f1f4b] border-[#0f1f4b] text-amber-200'
                    : 'bg-amber-50 border-amber-300 text-[#0f1f4b] hover:bg-amber-100'
                }`}
                title="Buka langsung Master Data Guru"
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Master Data Guru</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleManualSaveAll()}
              disabled={loadingWorkspace || saveStatus === 'saving'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              title="Simpan semua perubahan akun sekarang (Ctrl+S)"
            >
              {saveStatus === 'saving' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Save className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Simpan</span>
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('profil')}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap max-w-[180px]"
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
          {isCloudSession && saveStatus === 'error' && saveError && (
            <div className="no-print mb-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
              <span>
                <strong>Sinkronisasi Cloud tertunda:</strong> {saveError}
              </span>
              <button
                type="button"
                onClick={() => void handleManualSaveAll()}
                className="px-2.5 py-1 rounded-md bg-red-600 text-white font-semibold hover:bg-red-700 shrink-0 cursor-pointer"
              >
                Coba Lagi
              </button>
            </div>
          )}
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
              onForceSave={handleManualSaveAll}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onResetProfile={() => {
                setProfile(DEFAULT_PROFILE);
                showToast('Profil dikembalikan ke contoh default.');
              }}
            />
          )}

          {(route === 'perangkat' || route === 'cover') && (
            <PerangkatGeneratorView
              profile={profile}
              coverConfig={coverConfig}
              onChangeCoverConfig={setCoverConfig}
              onForceSave={handleManualSaveAll}
              initialTab={route === 'cover' ? 'cover' : undefined}
              initialDoc={activeDoc?.category === 'perangkat' ? activeDoc : null}
              onSaveDocument={handleSaveDocument}
            />
          )}

          {route === 'modul' && (
            <ModulAjarView
              profile={profile}
              documents={documents}
              initialDoc={
                activeDoc && (activeDoc.category === 'modul' || activeDoc.category === 'prompt')
                  ? activeDoc
                  : null
              }
              onSaveDocument={handleSaveDocument}
              onOpenLkpd={() => handleNavigate('lkpd')}
            />
          )}

          {(route === 'soal' || route === 'lkpd') && (
            <SoalGeneratorView
              profile={profile}
              documents={documents}
              initialMainTab={route === 'lkpd' ? 'lkpd' : undefined}
              initialDoc={
                activeDoc && (activeDoc.category === 'soal' || activeDoc.category === 'lkpd')
                  ? activeDoc
                  : null
              }
              onSaveDocument={handleSaveDocument}
            />
          )}

          {route === 'analisis' && (
            <ItemAnalysisView
              profile={profile}
              dataset={analysisDataset}
              onChange={setAnalysisDataset}
              onForceSave={handleManualSaveAll}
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
