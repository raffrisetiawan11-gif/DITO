import { getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  initializeFirestore,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyCOTSpHp1YYwZDcBjPixzpVSZKK-tXU_GA',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'dito-f9e46.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'dito-f9e46',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'dito-f9e46.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '991390061219',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:991390061219:web:fbbdeed8712c3ff0d6e516',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-50HT59GG5G',
};

const configuredDatabaseId = (
  import.meta.env.VITE_FIREBASE_DATABASE_ID ||
  'ai-studio-dito-83d84bab-6ad0-4254-ad5f-db9a77dfa975'
).trim();

const app = initializeApp(firebaseConfig);
const firestoreSettings = { experimentalAutoDetectLongPolling: true };
export const db =
  configuredDatabaseId && configuredDatabaseId !== '(default)'
    ? initializeFirestore(app, firestoreSettings, configuredDatabaseId)
    : initializeFirestore(app, firestoreSettings);
export const auth = getAuth(app);

export const ADMIN_BOOTSTRAP_EMAIL = 'raffri.setiawan11@guru.smp.belajar.id';
export const USERNAME_EMAIL_DOMAIN = 'guru.dito.app';

export function normalizeIdentifierToEmail(identifier: string): {
  email: string;
  isSyntheticUsername: boolean;
  displayIdentifier: string;
} {
  const clean = identifier.trim().toLowerCase();
  if (!clean) {
    throw new Error('Masukkan username atau email terlebih dahulu.');
  }
  if (clean.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      throw new Error('Format email tidak valid. Contoh: nama@sekolah.sch.id');
    }
    return { email: clean, isSyntheticUsername: false, displayIdentifier: clean };
  }
  if (!/^[a-z0-9._-]{3,40}$/.test(clean)) {
    throw new Error(
      'Username hanya boleh menggunakan huruf kecil, angka, titik (.), garis bawah (_), atau tanda hubung (-) dengan panjang 3–40 karakter.',
    );
  }
  return {
    email: `${clean}@${USERNAME_EMAIL_DOMAIN}`,
    isSyntheticUsername: true,
    displayIdentifier: clean,
  };
}

export function extractDisplayUsername(email: string | null | undefined): string {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return 'guru';
  const local = clean.split('@')[0] || 'guru';
  return local.replace(/[^a-z0-9._-]/g, '_').slice(0, 40) || 'guru';
}

export function isSyntheticAccountEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase().endsWith(`@${USERNAME_EMAIL_DOMAIN}`);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const code = (err as { code?: string })?.code || '';
  const combined = `${code} ${raw}`.toLowerCase();

  if (combined.includes('auth/operation-not-allowed')) {
    return 'Login Email/Password belum diaktifkan di Firebase Console. Buka Firebase Console → Authentication → Sign-in method → Email/Password → Aktifkan → Simpan.';
  }
  if (
    combined.includes('auth/invalid-credential') ||
    combined.includes('auth/wrong-password') ||
    combined.includes('auth/user-not-found')
  ) {
    return 'Username/email atau password tidak sesuai. Jika belum memiliki akun, silakan pilih tab "Daftar Akun".';
  }
  if (combined.includes('auth/email-already-in-use')) {
    return 'Username atau email ini sudah terdaftar. Silakan masuk menggunakan password Anda atau gunakan username/email lain.';
  }
  if (combined.includes('auth/weak-password')) {
    return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
  }
  if (combined.includes('auth/invalid-email')) {
    return 'Format username atau email tidak valid.';
  }
  if (combined.includes('auth/user-disabled')) {
    return 'Akun ini telah dinonaktifkan. Hubungi Admin DITO.';
  }
  if (combined.includes('auth/too-many-requests')) {
    return 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa menit lalu coba lagi.';
  }
  if (combined.includes('auth/network-request-failed')) {
    return 'Koneksi internet bermasalah. Periksa jaringan Anda lalu coba lagi.';
  }
  if (combined.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
    return `Domain "${host}" belum diizinkan di Firebase. Buka Firebase Console → Authentication → Settings → Authorized domains lalu tambahkan "${host}".`;
  }
  if (
    combined.includes('client is offline') ||
    combined.includes('failed to get document') ||
    combined.includes('unavailable')
  ) {
    return `Tidak dapat terhubung ke Cloud Firestore "${configuredDatabaseId || '(default)'}" pada proyek "dito-f9e46". Periksa koneksi internet Anda lalu coba lagi.`;
  }
  if (combined.includes('permission-denied') || combined.includes('missing or insufficient permissions')) {
    return 'Akses ke Cloud Firestore ditolak. Pastikan isi file firestore.rules sudah ditempel dan di-Publish pada tab Rules database "ai-studio-dito-83d84bab-6ad0-4254-ad5f-db9a77dfa975" di proyek "dito-f9e46".';
  }
  return raw || 'Gagal memproses login. Silakan coba lagi.';
}

export function formatFriendlyFirestoreError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  let inner = raw;
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed.error === 'string') {
      inner = parsed.error;
    }
  } catch {
    // Not a JSON-wrapped error
  }
  const lower = inner.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return 'Kuota harian Cloud Firestore habis (akan reset besok pagi). Data tetap tersimpan sementara di perangkat ini.';
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'Izin akses Cloud Firestore ditolak. Pastikan isi file firestore.rules sudah di-Publish di proyek "dito-f9e46" dan akun Anda terdaftar.';
  }
  if (lower.includes('unavailable') || lower.includes('client is offline') || lower.includes('failed to get document')) {
    return `Tidak dapat terhubung ke Cloud Firestore "${configuredDatabaseId || '(default)'}" pada proyek "dito-f9e46".`;
  }
  return inner || 'Gagal terhubung ke Cloud Firestore.';
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error(
        `Firestore database "${configuredDatabaseId || '(default)'}" tidak dapat dijangkau pada proyek "dito-f9e46".`,
      );
    }
  }
}
void testConnection();

export function subscribeToAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithIdentifierPassword(identifier: string, password: string) {
  const { email } = normalizeIdentifierToEmail(identifier);
  if (!password) {
    throw new Error('Masukkan password Anda.');
  }
  return signInWithEmailAndPassword(auth, email, password);
}

export async function registerTeacherWithIdentifierPassword(
  identifier: string,
  password: string,
  fullName: string,
) {
  const { email } = normalizeIdentifierToEmail(identifier);
  if (password.length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }
  const cleanName = fullName.trim();
  if (cleanName.length < 2) {
    throw new Error('Nama lengkap minimal 2 karakter.');
  }
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  try {
    await updateProfile(cred.user, { displayName: cleanName });
  } catch {
    // Non-fatal if displayName update fails
  }
  return cred;
}

const ADMIN_PROVISIONER_APP_NAME = 'dito-admin-provisioner';

export async function provisionTeacherLoginByAdmin(
  identifier: string,
  password: string,
  fullName: string,
): Promise<{
  uid: string;
  email: string;
  isSyntheticUsername: boolean;
  displayIdentifier: string;
}> {
  const normalized = normalizeIdentifierToEmail(identifier);
  if (password.length < 6) {
    throw new Error('Password guru minimal 6 karakter.');
  }
  const cleanName = fullName.trim();
  if (cleanName.length < 2) {
    throw new Error('Nama lengkap minimal 2 karakter.');
  }

  const existing = getApps().find((a) => a.name === ADMIN_PROVISIONER_APP_NAME);
  const secondaryApp = existing || initializeApp(firebaseConfig, ADMIN_PROVISIONER_APP_NAME);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, normalized.email, password);
    try {
      await updateProfile(cred.user, { displayName: cleanName });
    } catch {
      // Non-fatal if displayName update fails
    }
    return {
      uid: cred.user.uid,
      email: normalized.email,
      isSyntheticUsername: normalized.isSyntheticUsername,
      displayIdentifier: normalized.displayIdentifier,
    };
  } finally {
    try {
      await signOut(secondaryAuth);
    } catch {
      // Ignore cleanup sign-out failure
    }
  }
}

export async function sendPasswordResetForIdentifier(identifier: string): Promise<void> {
  const { email, isSyntheticUsername } = normalizeIdentifierToEmail(identifier);
  if (isSyntheticUsername) {
    throw new Error(
      'Reset password otomatis hanya tersedia untuk akun yang didaftarkan dengan alamat email aktif. Untuk akun berbasis username, silakan hubungi Admin.',
    );
  }
  await sendPasswordResetEmail(auth, email);
}

export async function resendVerificationEmailForCurrentUser(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Tidak ada sesi aktif.');
  if (isSyntheticAccountEmail(user.email)) {
    throw new Error('Verifikasi email tidak diperlukan untuk akun username.');
  }
  await sendEmailVerification(user);
}

export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors when offline
  }
}

export async function checkIsFirebaseAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  if (
    user.emailVerified &&
    (user.email || '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()
  ) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
