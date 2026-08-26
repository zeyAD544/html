import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';

/**
 * Firebase configuration comes from Vite env vars (VITE_ prefix so they are
 * available in the client bundle). These values are NOT secrets — the Firebase
 * web API key is safe to ship and access is governed by Firestore security
 * rules + Firebase Auth settings.
 */
/**
 * Firebase web configuration. The env vars take priority; the literals are
 * the standard public web-SDK config for this project (Firebase web API keys
 * are NOT secrets — access is governed by Firestore security rules and the
 * Auth authorized-domains allowlist).
 */
const firebaseConfig = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined) ?? 'AIzaSyBEZcNYQvsqDBQWBdFa16VwpH7xKiZwYo4',
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) ?? 'zeyadide.firebaseapp.com',
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined) ?? 'zeyadide',
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) ?? 'zeyadide.firebasestorage.app',
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) ?? '721655489577',
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined) ?? '1:721655489577:web:fdff926071cacb9cba2838',
  measurementId: (import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined) ?? 'G-HFS0XFFRX7',
};

/** True when the required minimum config is present — gates the auth backend switch. */
export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);

let app: FirebaseApp | null = null;

function ensureApp(): FirebaseApp {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase is not configured. Set the VITE_FIREBASE_* environment variables.');
  }
  if (!app) {
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  return app;
}

export function getFirebaseAuth(): Auth {
  return getAuth(ensureApp());
}

export function getFirestoreDb(): Firestore {
  return getFirestore(ensureApp());
}

/** Google Analytics — initialized lazily and only where supported (never throws). */
export async function getFirebaseAnalytics(): Promise<Analytics | null> {
  if (!isFirebaseConfigured || !firebaseConfig.measurementId) return null;
  try {
    if (await isSupported()) return getAnalytics(ensureApp());
  } catch {
    // Analytics is best-effort only.
  }
  return null;
}
