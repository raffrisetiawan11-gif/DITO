import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from '../lib/firebase';
import type { TeacherAccount } from './teachersData';
import type { SavedDocument } from '../types';
import type { TeacherWorkspacePayload } from './authApi';

// ---- Salted PBKDF2-SHA256 Passcode Hashing (Web Crypto, no plaintext in Firestore) ----
function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function hashPasscode(plain: string): Promise<{ salt: string; hash: string }> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(plain), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    key,
    256,
  );
  return {
    salt: toHex(saltBytes),
    hash: toHex(new Uint8Array(bits)),
  };
}

export async function verifyPasscode(plain: string, saltHex: string, expectedHashHex: string): Promise<boolean> {
  if (!plain || !saltHex || !expectedHashHex) return false;
  try {
    const saltBytes = fromHex(saltHex);
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(plain), 'PBKDF2', false, [
      'deriveBits',
    ]);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBytes as BufferSource, iterations: 100000, hash: 'SHA-256' },
      key,
      256,
    );
    const actual = toHex(new Uint8Array(bits));
    if (actual.length !== expectedHashHex.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) {
      diff |= actual.charCodeAt(i) ^ expectedHashHex.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

// Strip undefined fields recursively so Firestore accepts native Maps & Lists cleanly
export function sanitizeForFirestore<T>(input: T): T {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) {
    return input
      .filter((item) => item !== undefined)
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = sanitizeForFirestore(val);
      }
    }
    return out as T;
  }
  return input;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 80);
}

// ---- Admin Passcode Settings (/settings/adminAuth) ----
export interface CloudAdminAuthRecord {
  configured: boolean;
  passcodeHash?: string;
  passcodeSalt?: string;
  updatedByEmail?: string;
}

export function subscribeCloudAdminAuth(
  onData: (record: CloudAdminAuthRecord) => void,
  onError?: (error: unknown) => void,
): () => void {
  const ref = doc(db, 'settings', 'adminAuth');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData({ configured: false });
        return;
      }
      const data = snap.data() as {
        passcodeHash?: string;
        passcodeSalt?: string;
        updatedByEmail?: string;
      };
      onData({
        configured: Boolean(data.passcodeHash && data.passcodeSalt),
        passcodeHash: data.passcodeHash,
        passcodeSalt: data.passcodeSalt,
        updatedByEmail: data.updatedByEmail,
      });
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export async function fetchCloudAdminAuth(): Promise<CloudAdminAuthRecord> {
  const path = 'settings/adminAuth';
  try {
    const snap = await getDoc(doc(db, 'settings', 'adminAuth'));
    if (!snap.exists()) return { configured: false };
    const data = snap.data() as {
      passcodeHash?: string;
      passcodeSalt?: string;
      updatedByEmail?: string;
    };
    return {
      configured: Boolean(data.passcodeHash && data.passcodeSalt),
      passcodeHash: data.passcodeHash,
      passcodeSalt: data.passcodeSalt,
      updatedByEmail: data.updatedByEmail,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudAdminPasscode(newPasscode: string): Promise<void> {
  const path = 'settings/adminAuth';
  const userEmail = (auth.currentUser?.email || '').slice(0, 200);
  const { salt, hash } = await hashPasscode(newPasscode);
  try {
    const ref = doc(db, 'settings', 'adminAuth');
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        passcodeHash: hash,
        passcodeSalt: salt,
        updatedByEmail: userEmail,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        passcodeHash: hash,
        passcodeSalt: salt,
        updatedByEmail: userEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---- Teacher Accounts (/teachers/{teacherId}) ----
function mapDocToTeacher(id: string, data: Record<string, unknown>): TeacherAccount {
  const createdTs = data.createdAt as { toDate?: () => Date } | string | undefined;
  const updatedTs = data.updatedAt as { toDate?: () => Date } | string | undefined;
  return {
    id,
    username: String(data.username || ''),
    fullName: String(data.fullName || ''),
    nickname: String(data.nickname || ''),
    school: String(data.school || ''),
    googleEmail: String(data.googleEmail || ''),
    ownerUid: String(data.ownerUid || ''),
    isActive: Boolean(data.isActive),
    createdAt:
      createdTs && typeof createdTs === 'object' && typeof createdTs.toDate === 'function'
        ? createdTs.toDate().toISOString()
        : typeof createdTs === 'string'
          ? createdTs
          : undefined,
    updatedAt:
      updatedTs && typeof updatedTs === 'object' && typeof updatedTs.toDate === 'function'
        ? updatedTs.toDate().toISOString()
        : typeof updatedTs === 'string'
          ? updatedTs
          : undefined,
  };
}

export function subscribeCloudTeachersAdmin(
  onData: (teachers: TeacherAccount[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const q = query(collection(db, 'teachers'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapDocToTeacher(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export async function fetchCloudTeachersAdmin(): Promise<TeacherAccount[]> {
  const path = 'teachers';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToTeacher(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CloudTeacherInput {
  id?: string;
  username: string;
  fullName: string;
  nickname?: string;
  school: string;
  googleEmail?: string;
  ownerUid?: string;
  password?: string;
  isActive: boolean;
}

export async function saveCloudTeacherAdmin(input: CloudTeacherInput): Promise<TeacherAccount> {
  const cleanUsername = input.username.trim().toLowerCase().slice(0, 40);
  const cleanFullName = input.fullName.trim().slice(0, 150);
  const cleanNickname = (input.nickname || '').trim().slice(0, 60);
  const cleanSchool = input.school.trim().slice(0, 150);
  const cleanEmail = (input.googleEmail || '').trim().toLowerCase().slice(0, 200);

  const isEdit = Boolean(input.id && VALID_ID_RE.test(input.id));
  const id = isEdit ? (input.id as string) : makeSafeId('tch');
  const path = `teachers/${id}`;

  try {
    const ref = doc(db, 'teachers', id);
    if (isEdit) {
      const updates: Record<string, unknown> = {
        username: cleanUsername,
        fullName: cleanFullName,
        nickname: cleanNickname,
        school: cleanSchool,
        googleEmail: cleanEmail,
        isActive: Boolean(input.isActive),
        updatedAt: serverTimestamp(),
      };
      if (input.ownerUid && input.ownerUid.trim()) {
        updates.ownerUid = input.ownerUid.trim().slice(0, 128);
      }
      if (input.password && input.password.trim()) {
        const { salt, hash } = await hashPasscode(input.password);
        updates.passwordHash = hash;
        updates.passwordSalt = salt;
      }
      await updateDoc(ref, updates);
    } else {
      const payload: Record<string, unknown> = {
        id,
        username: cleanUsername,
        fullName: cleanFullName,
        nickname: cleanNickname,
        school: cleanSchool,
        googleEmail: cleanEmail,
        ownerUid: (input.ownerUid || '').trim().slice(0, 128),
        isActive: Boolean(input.isActive),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (input.password && input.password.trim()) {
        const { salt, hash } = await hashPasscode(input.password);
        payload.passwordHash = hash;
        payload.passwordSalt = salt;
      }
      await setDoc(ref, payload);
    }
    const fresh = await getDoc(ref);
    return mapDocToTeacher(fresh.id, (fresh.data() || {}) as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCloudTeacherAdmin(id: string): Promise<void> {
  const path = `teachers/${id}`;
  try {
    await deleteDoc(doc(db, 'teachers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function findLinkedTeacherForUser(
  uid: string,
  email: string,
  emailVerified = false,
): Promise<TeacherAccount | null> {
  const path = 'teachers';
  try {
    const byUid = await getDocs(
      query(collection(db, path), where('ownerUid', '==', uid), limit(1)),
    );
    if (!byUid.empty) {
      const d = byUid.docs[0];
      return mapDocToTeacher(d.id, d.data() as Record<string, unknown>);
    }
    if (!emailVerified) return null;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) return null;
    const byEmail = await getDocs(
      query(collection(db, path), where('googleEmail', '==', normalizedEmail), limit(1)),
    );
    if (!byEmail.empty) {
      const d = byEmail.docs[0];
      const teacher = mapDocToTeacher(d.id, d.data() as Record<string, unknown>);
      if (teacher.isActive && !teacher.ownerUid) {
        await updateDoc(doc(db, 'teachers', d.id), {
          ownerUid: uid,
          updatedAt: serverTimestamp(),
        });
        teacher.ownerUid = uid;
      }
      return teacher;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---- Per-Account Workspace (/workspaces/{workspaceId} + /documents/{docId}) ----
function mapDocToSavedDocument(id: string, raw: Record<string, unknown>): SavedDocument {
  const createdTs = raw.createdAt as { toDate?: () => Date } | string | undefined;
  const updatedTs = raw.updatedAt as { toDate?: () => Date } | string | undefined;
  return {
    id: String(raw.id || id),
    category: raw.category,
    title: String(raw.title || ''),
    subtitle: String(raw.subtitle || ''),
    kelas: String(raw.kelas || ''),
    data: raw.data,
    createdAt:
      createdTs && typeof createdTs === 'object' && typeof createdTs.toDate === 'function'
        ? createdTs.toDate().toISOString()
        : typeof createdTs === 'string'
          ? createdTs
          : new Date().toISOString(),
    updatedAt:
      updatedTs && typeof updatedTs === 'object' && typeof updatedTs.toDate === 'function'
        ? updatedTs.toDate().toISOString()
        : typeof updatedTs === 'string'
          ? updatedTs
          : new Date().toISOString(),
  } as SavedDocument;
}

function buildDocsQuery(workspaceId: string, ownerUid?: string, isAdmin?: boolean) {
  const docsCol = collection(db, `workspaces/${workspaceId}/documents`);
  // Non-admin teachers must filter by ownerUid to satisfy Firestore list security rules
  if (!isAdmin && ownerUid) {
    return query(docsCol, where('ownerUid', '==', ownerUid), limit(200));
  }
  return query(docsCol, limit(200));
}

export async function fetchCloudWorkspace(
  workspaceId: string,
  ownerUid?: string,
  isAdmin = false,
): Promise<TeacherWorkspacePayload | null> {
  const corePath = `workspaces/${workspaceId}`;
  try {
    const coreSnap = await getDoc(doc(db, 'workspaces', workspaceId));
    const docsSnap = await getDocs(buildDocsQuery(workspaceId, ownerUid, isAdmin));
    const documents = docsSnap.docs
      .map((d) => mapDocToSavedDocument(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

    if (!coreSnap.exists() && documents.length === 0) {
      return null;
    }

    const core = (coreSnap.data() || {}) as Record<string, unknown>;
    const updatedTs = core.updatedAt as { toDate?: () => Date } | string | undefined;
    return {
      profile: (core.profile as Record<string, unknown>) || {},
      coverConfig: (core.coverConfig as Record<string, unknown>) || {},
      documents,
      analysisDataset: (core.analysisDataset as Record<string, unknown>) || {},
      rubricRecords: Array.isArray(core.rubricRecords) ? core.rubricRecords : [],
      updatedAt:
        updatedTs && typeof updatedTs === 'object' && typeof updatedTs.toDate === 'function'
          ? updatedTs.toDate().toISOString()
          : typeof updatedTs === 'string'
            ? updatedTs
            : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, corePath);
  }
}

export function subscribeCloudWorkspaceCore(
  workspaceId: string,
  onData: (core: Omit<TeacherWorkspacePayload, 'documents'> | null) => void,
  onError?: (error: unknown) => void,
): () => void {
  const ref = doc(db, 'workspaces', workspaceId);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const core = (snap.data() || {}) as Record<string, unknown>;
      const updatedTs = core.updatedAt as { toDate?: () => Date } | string | undefined;
      onData({
        profile: (core.profile as Record<string, unknown>) || {},
        coverConfig: (core.coverConfig as Record<string, unknown>) || {},
        analysisDataset: (core.analysisDataset as Record<string, unknown>) || {},
        rubricRecords: Array.isArray(core.rubricRecords) ? core.rubricRecords : [],
        updatedAt:
          updatedTs && typeof updatedTs === 'object' && typeof updatedTs.toDate === 'function'
            ? updatedTs.toDate().toISOString()
            : typeof updatedTs === 'string'
              ? updatedTs
              : undefined,
      });
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export function subscribeCloudDocuments(
  workspaceId: string,
  ownerUid: string,
  isAdmin: boolean,
  onData: (docs: SavedDocument[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const q = buildDocsQuery(workspaceId, ownerUid, isAdmin);
  return onSnapshot(
    q,
    (snap) => {
      if (snap.metadata.hasPendingWrites) return;
      const docs = snap.docs
        .map((d) => mapDocToSavedDocument(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onData(docs);
    },
    (err) => {
      if (onError) onError(err);
    },
  );
}

export async function saveCloudWorkspaceCore(
  workspaceId: string,
  ownerUid: string,
  role: 'admin' | 'teacher',
  payload: Omit<TeacherWorkspacePayload, 'documents'>,
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId);
    const snap = await getDoc(ref);
    const cleanProfile = sanitizeForFirestore(payload.profile || {});
    const cleanCover = sanitizeForFirestore(payload.coverConfig || {});
    const cleanAnalysis = sanitizeForFirestore(payload.analysisDataset || {});
    const cleanRubrics = sanitizeForFirestore(
      Array.isArray(payload.rubricRecords) ? payload.rubricRecords.slice(0, 500) : [],
    );

    if (snap.exists()) {
      await updateDoc(ref, {
        profile: cleanProfile,
        coverConfig: cleanCover,
        analysisDataset: cleanAnalysis,
        rubricRecords: cleanRubrics,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: workspaceId,
        ownerUid,
        role,
        profile: cleanProfile,
        coverConfig: cleanCover,
        analysisDataset: cleanAnalysis,
        rubricRecords: cleanRubrics,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function sanitizeDocId(rawId: string): string {
  const clean = String(rawId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return clean.length >= 2 ? clean : makeSafeId('doc');
}

export async function upsertCloudDocument(
  workspaceId: string,
  ownerUid: string,
  savedDoc: SavedDocument,
): Promise<void> {
  const docId = sanitizeDocId(savedDoc.id);
  const path = `workspaces/${workspaceId}/documents/${docId}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId, 'documents', docId);
    const snap = await getDoc(ref);
    const cleanData = sanitizeForFirestore(
      savedDoc.data && typeof savedDoc.data === 'object' ? savedDoc.data : {},
    );
    const title = String(savedDoc.title || 'Dokumen Tanpa Judul').slice(0, 300);
    const subtitle = String(savedDoc.subtitle || '').slice(0, 400);
    const kelas = String(savedDoc.kelas || '').slice(0, 40);
    const allowedCategories = ['perangkat', 'modul', 'lkpd', 'soal', 'vocab', 'prompt', 'game'];
    const category = allowedCategories.includes(savedDoc.category) ? savedDoc.category : 'modul';

    if (snap.exists()) {
      await updateDoc(ref, {
        category,
        title,
        subtitle,
        kelas,
        data: cleanData,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: docId,
        ownerId: workspaceId,
        ownerUid,
        category,
        title,
        subtitle,
        kelas,
        data: cleanData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudDocument(workspaceId: string, rawDocId: string): Promise<void> {
  const docId = sanitizeDocId(rawDocId);
  const path = `workspaces/${workspaceId}/documents/${docId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
