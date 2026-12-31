import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY?.trim() ||
    'AIzaSyCZyw81WA5DK2p_NnM6KTE2C7KBgrMeLXQ',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ||
    'iqqa-ecom.firebaseapp.com',
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || 'iqqa-ecom',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ||
    'iqqa-ecom.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '616315690789',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID?.trim() ||
    '1:616315690789:web:e19749bdea4e1b01c0c4cc',
  measurementId:
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim() || 'G-2N93PF3S6S',
};

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export interface GoogleSignInResult {
  idToken: string;
  email: string;
  name: string;
}

export async function signInWithGooglePopup(): Promise<GoogleSignInResult> {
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
  try {
    await firebaseSignOut(auth);
  } catch {
    // Ignore Firebase sign-out errors during app logout
  }
}
