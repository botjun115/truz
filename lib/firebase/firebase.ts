import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const EMULATOR_PROJECT_ID = "demo-truz";
const AUTH_EMULATOR_URL = "http://127.0.0.1:9099";
const FIRESTORE_EMULATOR_HOST = "127.0.0.1";
const FIRESTORE_EMULATOR_PORT = 8080;

/**
 * Firebase初期化。
 * 通常は .env.local の NEXT_PUBLIC_FIREBASE_* から読む。
 * Emulator利用時は demo-truz 以外を拒否し、接続失敗時も本番へ切り替えない。
 * getApps()で二重初期化を防ぐ(Next.jsのHMR/SSRで複数回importされても安全)。
 */
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

function emulatorRequested(): boolean {
  return process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";
}

function assertEmulatorProject(): void {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? "";
  if (projectId !== EMULATOR_PROJECT_ID) {
    throw new Error(
      "Firebase Emulator接続は demo-truz 以外では許可されていません。本番環境へは切り替えません。",
    );
  }
}

function connectDemoEmulators(authClient: Auth, dbClient: Firestore): void {
  const globalState = globalThis as typeof globalThis & {
    __TRUZ_FIREBASE_EMULATORS_CONNECTED__?: boolean;
  };
  if (globalState.__TRUZ_FIREBASE_EMULATORS_CONNECTED__) return;

  try {
    connectAuthEmulator(authClient, AUTH_EMULATOR_URL);
    connectFirestoreEmulator(dbClient, FIRESTORE_EMULATOR_HOST, FIRESTORE_EMULATOR_PORT);
    globalState.__TRUZ_FIREBASE_EMULATORS_CONNECTED__ = true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown error";
    throw new Error(
      `Firebase Emulatorへの接続に失敗しました。本番環境へは切り替えません。 ${detail}`,
    );
  }
}

if (emulatorRequested()) {
  assertEmulatorProject();
}

const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

if (emulatorRequested() && app.options.projectId !== EMULATOR_PROJECT_ID) {
  throw new Error(
    "Firebase Emulator接続は demo-truz 以外では許可されていません。本番環境へは切り替えません。",
  );
}

export const auth: Auth = getAuth(app);
export const db: Firestore = emulatorRequested()
  ? initializeFirestore(app, { experimentalForceLongPolling: true })
  : getFirestore(app);
export const storage: FirebaseStorage = getStorage(app);

if (emulatorRequested()) {
  connectDemoEmulators(auth, db);
}

export default app;
