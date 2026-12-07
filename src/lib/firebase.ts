import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

const env = import.meta.env;
const resolvedFirebaseConfig = {
  ...firebaseConfig,
  apiKey: env.VITE_FIREBASE_API_KEY || firebaseConfig.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || firebaseConfig.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || firebaseConfig.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseConfig.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || firebaseConfig.appId,
  firestoreDatabaseId: env.VITE_FIREBASE_DATABASE_ID || firebaseConfig.firestoreDatabaseId,
};

export const FIREBASE_PROJECT_ID = resolvedFirebaseConfig.projectId;
export const FIREBASE_AUTH_SETTINGS_URL = `https://console.firebase.google.com/project/${resolvedFirebaseConfig.projectId}/authentication/settings`;

const app = initializeApp(resolvedFirebaseConfig);
export const db = getFirestore(app, resolvedFirebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Clean Google login provider (do not force sensitive Sheets scope during initial login
// to prevent OAuth consent popup cancellations / auth/popup-closed-by-user errors)
const googleLoginProvider = new GoogleAuthProvider();
googleLoginProvider.setCustomParameters({
  prompt: 'select_account',
});

// Strict in-memory caching for OAuth access token (never localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningInFlag = false;

export class AuthPopupError extends Error {
  code: string;
  cancelled: boolean;

  constructor(message: string, code: string, cancelled = false) {
    super(message);
    this.name = 'AuthPopupError';
    this.code = code;
    this.cancelled = cancelled;
  }
}

export function getIsSigningIn(): boolean {
  return isSigningInFlag;
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearGoogleAccessToken(): void {
  cachedAccessToken = null;
}

function mapFirebaseAuthError(err: unknown, context: 'login' | 'sheets'): AuthPopupError {
  const code = (err as { code?: string })?.code || '';
  const targetLabel = context === 'sheets' ? 'persetujuan Google Sheets' : 'login Google';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new AuthPopupError(
      `Jendela ${targetLabel} ditutup sebelum proses selesai. Silakan klik tombol lagi dan tunggu hingga jendela Google tertutup otomatis (pastikan pop-up tidak diblokir browser).`,
      code,
      true
    );
  }
  if (code === 'auth/popup-blocked') {
    return new AuthPopupError(
      `Jendela pop-up ${targetLabel} diblokir oleh browser. Izinkan pop-up untuk situs ini pada bilah alamat browser, lalu coba lagi.`,
      code,
      false
    );
  }
  if (code === 'auth/network-request-failed') {
    return new AuthPopupError(
      'Koneksi internet terputus saat menghubungi layanan Google. Periksa jaringan Anda lalu coba lagi.',
      code,
      false
    );
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'domain-anda.vercel.app';
    return new AuthPopupError(
      `Domain "${host}" belum terdaftar di Authorized Domains Firebase Authentication. Tambahkan "${host}" pada Firebase Console → Authentication → Settings → Authorized domains agar login Google & database terkoneksi.`,
      code,
      false
    );
  }
  if (err instanceof AuthPopupError) {
    return err;
  }
  return new AuthPopupError(
    err instanceof Error ? err.message : `Gagal memproses ${targetLabel}. Silakan coba lagi.`,
    code || 'auth/unknown',
    false
  );
}

export async function signInWithGoogle(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  if (isSigningInFlag) {
    throw new AuthPopupError(
      'Proses login Google sedang berlangsung. Selesaikan jendela pop-up yang sudah terbuka.',
      'auth/popup-in-progress',
      true
    );
  }

  isSigningInFlag = true;
  try {
    const result = await signInWithPopup(auth, googleLoginProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
    }
    return {
      user: result.user,
      accessToken: cachedAccessToken,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    // In iframe / strict COOP browsers, auth can occasionally complete right as the popup reports closed
    if (code === 'auth/popup-closed-by-user') {
      await new Promise((resolve) => setTimeout(resolve, 350));
      if (auth.currentUser) {
        return {
          user: auth.currentUser,
          accessToken: cachedAccessToken,
        };
      }
    }
    throw mapFirebaseAuthError(err, 'login');
  } finally {
    isSigningInFlag = false;
  }
}

export async function reconnectGoogleSheets(): Promise<string> {
  if (isSigningInFlag) {
    throw new AuthPopupError(
      'Jendela persetujuan Google sedang terbuka. Selesaikan proses pada jendela tersebut terlebih dahulu.',
      'auth/popup-in-progress',
      true
    );
  }

  isSigningInFlag = true;
  try {
    const sheetsProvider = new GoogleAuthProvider();
    sheetsProvider.addScope(SHEETS_SCOPE);
    sheetsProvider.setCustomParameters({
      prompt: 'consent',
      include_granted_scopes: 'true',
      ...(auth.currentUser?.email ? { login_hint: auth.currentUser.email } : {}),
    });

    // Call signInWithPopup directly (single popup within the user click gesture;
    // avoids chaining a second popup after reauthenticateWithPopup failure)
    const result = await signInWithPopup(auth, sheetsProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new AuthPopupError(
        'Token akses Google Sheets tidak diterima. Pastikan Anda mencentang izin Google Sheets pada jendela persetujuan Google.',
        'auth/missing-sheets-token',
        false
      );
    }
    cachedAccessToken = credential.accessToken;
    return cachedAccessToken;
  } catch (err) {
    throw mapFirebaseAuthError(err, 'sheets');
  } finally {
    isSigningInFlag = false;
  }
}

export async function logoutGoogle(): Promise<void> {
  cachedAccessToken = null;
  await signOut(auth);
}

// Startup Firestore connection validation
async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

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
  path: string | null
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
