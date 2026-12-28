import { FirebaseError } from "firebase/app";
import {
  GoogleAuthProvider,
  getRedirectResult,
  linkWithPopup,
  linkWithRedirect,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  type Auth,
  type User as FirebaseUser,
} from "firebase/auth";

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
googleProvider.addScope("email");
googleProvider.addScope("profile");

export function googleAuthErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === "emulator-google-unsupported") {
    return "この確認用環境ではGoogleログインを使えません。";
  }

  const code = error instanceof FirebaseError ? error.code : "";
  if (code === "auth/operation-not-allowed") {
    return "Googleログインが無効です。FirebaseコンソールのAuthenticationでGoogleを有効にしてください。";
  }
  if (code === "auth/unauthorized-domain") {
    return "このドメインではGoogleログインが許可されていません。";
  }
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "Googleログインがキャンセルされました。";
  }
  if (code === "auth/popup-blocked") {
    return "ポップアップがブロックされました。もう一度お試しください。";
  }
  if (code === "auth/network-request-failed") {
    return "通信を確認して、もう一度お試しください。";
  }
  if (code === "auth/account-exists-with-different-credential") {
    return "このGoogleアカウントは別のログイン方法で使われています。";
  }
  return "Googleでログインできませんでした。";
}

export function isGoogleLinked(user: FirebaseUser | null): boolean {
  return Boolean(user?.providerData.some((provider) => provider.providerId === "google.com"));
}

function emulatorAuthEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";
}

function prefersRedirect(): boolean {
  if (typeof window === "undefined") return true;
  const ua = navigator.userAgent;
  const ios =
    /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return ios || standalone || /android/i.test(ua);
}

function isCredentialInUse(error: unknown): boolean {
  const code = error instanceof FirebaseError ? error.code : "";
  return code === "auth/credential-already-in-use" || code === "auth/email-already-in-use";
}

async function signInWithGoogleCredentialFromError(auth: Auth, error: unknown): Promise<boolean> {
  if (!isCredentialInUse(error) || !(error instanceof FirebaseError)) return false;
  const credential = GoogleAuthProvider.credentialFromError(error);
  if (!credential) return false;
  await signInWithCredential(auth, credential);
  return true;
}

async function startGoogleRedirect(auth: Auth, current: FirebaseUser | null): Promise<void> {
  if (current?.isAnonymous) {
    await linkWithRedirect(current, googleProvider);
    return;
  }
  await signInWithRedirect(auth, googleProvider);
}

export async function completeGoogleRedirect(auth: Auth): Promise<void> {
  if (emulatorAuthEnabled()) return;
  try {
    await getRedirectResult(auth);
  } catch (error) {
    const recovered = await signInWithGoogleCredentialFromError(auth, error);
    if (!recovered) throw error;
  }
}

export async function signInOrLinkGoogle(auth: Auth): Promise<void> {
  if (emulatorAuthEnabled()) {
    throw new Error("emulator-google-unsupported");
  }

  const current = auth.currentUser;
  if (isGoogleLinked(current)) return;

  const useRedirect = prefersRedirect();

  try {
    if (current?.isAnonymous) {
      if (useRedirect) {
        await linkWithRedirect(current, googleProvider);
        return;
      }
      await linkWithPopup(current, googleProvider);
      return;
    }

    if (useRedirect) {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    const recovered = await signInWithGoogleCredentialFromError(auth, error);
    if (recovered) return;

    const code = error instanceof FirebaseError ? error.code : "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      await startGoogleRedirect(auth, current);
      return;
    }
    throw error;
  }
}
