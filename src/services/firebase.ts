import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
} from 'firebase/auth';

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
}

export async function signInWithGooglePopup(): Promise<GoogleSignInResult> {
  const auth = getFirebaseAuth();
  const credential = await signInWithPopup(auth, googleProvider);
  // IMPORTANT: Send the Firebase ID token (not the Google OAuth access token)
  const idToken = await credential.user.getIdToken(true);
  return {
    idToken,
    email: credential.user.email || '',
    name: credential.user.displayName || '',
  };
}

export async function signOutFirebase(): Promise<void> {
  if (!cachedAuth) return;
  try {
    await firebaseSignOut(cachedAuth);
  } catch {
    // Ignore Firebase sign-out errors during app logout
  }
}
