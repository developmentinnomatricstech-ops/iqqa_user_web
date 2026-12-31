import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type Auth,
} from 'firebase/auth';

const REDIRECT_PENDING_KEY = 'iqqa_google_redirect_pending';

function setRedirectPending(pending: boolean): void {
  try {
    if (pending) sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
    else sessionStorage.removeItem(REDIRECT_PENDING_KEY);
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function isRedirectPending(): boolean {
  try {
    return sessionStorage.getItem(REDIRECT_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

function canUsePopup(): boolean {
  return typeof window !== 'undefined' && typeof window.open === 'function';
}

function isWindowOpenError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg = 'message' in err ? String((err as { message?: unknown }).message ?? '') : '';
  return /window\.open\s+is\s+not\s+a\s+function/i.test(msg);
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || '',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim() || undefined,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId,
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

function getFirebaseAuth(): Auth {
  if (!isFirebaseConfigured()) {
    const err = new Error(
      'Firebase configuration is missing. Set VITE_FIREBASE_* variables in Vercel or your local .env file.',
    ) as Error & { code?: string };
    err.code = 'auth/missing-config';
    throw err;
  }
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  return cachedAuth;
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface GoogleSignInResult {
  idToken: string;
  email: string;
  name: string;
  redirected?: boolean;
}

async function startRedirectFallback(auth: Auth): Promise<GoogleSignInResult> {
  setRedirectPending(true);
  try {
    await signInWithRedirect(auth, googleProvider);
    return { idToken: '', email: '', name: '', redirected: true };
  } catch (err) {
    setRedirectPending(false);
    const wrapped = new Error(
      'Google Sign-In cannot open a popup in this browser or preview.',
    ) as Error & { code?: string };
    wrapped.code =
      err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
        ? err.code
        : 'auth/environment-unsupported';
    throw wrapped;
  }
}

export async function signInWithGooglePopup(): Promise<GoogleSignInResult> {
  const auth = getFirebaseAuth();

  // In embedded previews, in-app WebViews, or restricted browsers where window.open
  // is removed/overridden, fall back to full-page redirect instead of crashing.
  if (!canUsePopup()) {
    return startRedirectFallback(auth);
  }

  try {
    const credential = await signInWithPopup(auth, googleProvider);
    // IMPORTANT: Send the Firebase ID token (not the Google OAuth access token)
    const idToken = await credential.user.getIdToken(true);
    return {
      idToken,
      email: credential.user.email || '',
      name: credential.user.displayName || '',
    };
  } catch (err) {
    if (isWindowOpenError(err)) {
      return startRedirectFallback(auth);
    }
    throw err;
  }
}

let redirectResultPromise: Promise<GoogleSignInResult | null> | null = null;

export async function consumeGoogleRedirectResult(): Promise<GoogleSignInResult | null> {
  if (redirectResultPromise) return redirectResultPromise;
  if (!isRedirectPending()) return null;
  if (!isFirebaseConfigured()) {
    setRedirectPending(false);
    return null;
  }

  redirectResultPromise = (async () => {
    try {
      const auth = getFirebaseAuth();
      const credential = await getRedirectResult(auth);
      setRedirectPending(false);
      if (!credential?.user) return null;
      const idToken = await credential.user.getIdToken(true);
      return {
        idToken,
        email: credential.user.email || '',
        name: credential.user.displayName || '',
      };
    } catch (err) {
      setRedirectPending(false);
      throw err;
    }
  })();

  return redirectResultPromise;
}

export async function signOutFirebase(): Promise<void> {
  if (!cachedAuth) return;
  try {
    await firebaseSignOut(cachedAuth);
  } catch {
    // Ignore Firebase sign-out errors during app logout
  }
}
